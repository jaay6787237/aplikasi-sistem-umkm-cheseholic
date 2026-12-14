import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { dispatchLogs, inventoryItems, orders, outlets } from './schema.ts';
import { CHEESEHOLIC_OUTLETS, CHEESEHOLIC_PRODUCTS } from '../data/cheeseholicData.ts';
import { INITIAL_DISPATCH_LOGS, INITIAL_OUTLET_STOCKS } from '../data/initialInventory.ts';
import { type DirectOrder, INITIAL_DIRECT_ORDERS, type OrderStatus } from '../utils/orderManager.ts';
import { type DispatchStatus, type StockDispatchLog, type VariantStock } from '../utils/inventoryManager.ts';
import { BRANCH_OPTIONS, normalizeBranchId } from '../utils/branchFilter.ts';

let seedPromise: Promise<void> | null = null;

function resolveProductMeta(productName: string, productId?: string): { id: string; name: string } {
  const byId = productId
    ? CHEESEHOLIC_PRODUCTS.find((p) => p.id === productId)
    : undefined;
  if (byId) return { id: byId.id, name: byId.name };

  const normalized = productName.trim().toLowerCase();
  const byName = CHEESEHOLIC_PRODUCTS.find(
    (p) => p.name.toLowerCase() === normalized || normalized.includes(p.name.toLowerCase())
  );
  if (byName) return { id: byName.id, name: byName.name };

  return {
    id: normalized.replace(/\s+/g, '-'),
    name: productName,
  };
}

export async function ensureInitialSeedInPg(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const existingOutlets = await db.select({ id: outlets.id }).from(outlets).limit(1);
        if (existingOutlets.length === 0) {
          for (const outlet of CHEESEHOLIC_OUTLETS) {
            const branchMeta = BRANCH_OPTIONS.find((b) => b.id === outlet.id);
            await db
              .insert(outlets)
              .values({
                id: outlet.id,
                name: outlet.name,
                shortName: branchMeta?.shortName || outlet.name.replace('Outlet ', ''),
                hours: outlet.hours,
                location: outlet.location,
                address: outlet.address,
                phone: outlet.phoneDisplay,
              })
              .onConflictDoNothing();
          }
        }

        const existingInventory = await db
          .select({ id: inventoryItems.id })
          .from(inventoryItems)
          .limit(1);

        if (existingInventory.length === 0) {
          for (const [outletId, variants] of Object.entries(INITIAL_OUTLET_STOCKS)) {
            const normalizedOutletId = normalizeBranchId(outletId);
            for (const variant of Object.values(variants)) {
              const productMeta = resolveProductMeta(variant.productId, variant.productId);
              await db
                .insert(inventoryItems)
                .values({
                  id: `${normalizedOutletId}:${variant.productId}`,
                  outletId: normalizedOutletId,
                  productId: variant.productId,
                  productName: productMeta.name,
                  stock: variant.stock,
                  minStock: variant.minAlertThreshold,
                  maxStock: variant.maxCapacity,
                })
                .onConflictDoNothing();
            }
          }
        }

        const existingOrders = await db.select({ id: orders.id }).from(orders).limit(1);
        if (existingOrders.length === 0) {
          for (const order of INITIAL_DIRECT_ORDERS) {
            const normalizedOutletId = normalizeBranchId(order.outletId);
            await db
              .insert(orders)
              .values({
                id: order.id,
                createdAtLabel: order.createdAt,
                outletId: normalizedOutletId,
                outletName: order.outletName,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                deliveryMode: order.deliveryMode,
                address: order.address ?? null,
                notes: order.notes ?? null,
                paymentMethod: order.paymentMethod,
                paymentStatus: order.paymentStatus,
                items: order.items,
                totalQty: order.totalQty,
                totalPrice: order.totalPrice,
                status: order.status,
                readByOutlet: order.readByOutlet,
              })
              .onConflictDoNothing();
          }
        }

        const existingDispatches = await db
          .select({ id: dispatchLogs.id })
          .from(dispatchLogs)
          .limit(1);

        if (existingDispatches.length === 0) {
          for (const log of INITIAL_DISPATCH_LOGS) {
            const normalizedTargetId = normalizeBranchId(log.targetOutletId);
            const productMeta = resolveProductMeta(log.productName);
            await db
              .insert(dispatchLogs)
              .values({
                id: log.id,
                timestamp: log.timestamp,
                fromOutletOrKitchen: log.fromOutletOrKitchen,
                targetOutletId: normalizedTargetId,
                targetOutletName: log.targetOutletName,
                productId: productMeta.id,
                productName: log.productName,
                quantity: log.quantity,
                courierName: log.courierName,
                courierPhone: log.courierPhone || '',
                status: log.status,
                notes: log.notes ?? null,
              })
              .onConflictDoNothing();
          }
        }
      } catch (err) {
        seedPromise = null;
        throw err;
      }
    })();
  }
  return seedPromise;
}

export async function getInventoryMapFromPg(): Promise<Record<string, Record<string, VariantStock>>> {
  try {
    await ensureInitialSeedInPg();
    const rows = await db.select().from(inventoryItems);
    const map: Record<string, Record<string, VariantStock>> = {};

    for (const row of rows) {
      if (!map[row.outletId]) {
        map[row.outletId] = {};
      }
      map[row.outletId][row.productId] = {
        productId: row.productId,
        stock: row.stock,
        minAlertThreshold: row.minStock,
        maxCapacity: row.maxStock,
      };
    }

    return map;
  } catch (error) {
    console.error('Database inventory read failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getFullStateFromPg(): Promise<{
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  dispatchLogs: StockDispatchLog[];
  lastUpdated: string;
  version: number;
}> {
  try {
    await ensureInitialSeedInPg();

    const [orderRows, invMap, dispatchRows] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.updatedAt)),
      getInventoryMapFromPg(),
      db.select().from(dispatchLogs).orderBy(desc(dispatchLogs.updatedAt)),
    ]);

    const mappedOrders: DirectOrder[] = orderRows.map((row) => ({
      id: row.id,
      createdAt: row.createdAtLabel,
      outletId: row.outletId,
      outletName: row.outletName,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      deliveryMode: row.deliveryMode as DirectOrder['deliveryMode'],
      address: row.address ?? undefined,
      notes: row.notes ?? undefined,
      paymentMethod: row.paymentMethod as DirectOrder['paymentMethod'],
      paymentStatus: row.paymentStatus as DirectOrder['paymentStatus'],
      items: row.items,
      totalQty: row.totalQty,
      totalPrice: row.totalPrice,
      status: row.status as OrderStatus,
      readByOutlet: row.readByOutlet,
    }));

    const mappedDispatches: StockDispatchLog[] = dispatchRows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      fromOutletOrKitchen: row.fromOutletOrKitchen,
      targetOutletId: row.targetOutletId,
      targetOutletName: row.targetOutletName,
      productName: row.productName,
      quantity: row.quantity,
      courierName: row.courierName,
      courierPhone: row.courierPhone,
      status: row.status as DispatchStatus,
      notes: row.notes ?? undefined,
    }));

    return {
      orders: mappedOrders,
      inventory: invMap,
      dispatchLogs: mappedDispatches,
      lastUpdated: new Date().toISOString(),
      version: mappedOrders.length + mappedDispatches.length + 1,
    };
  } catch (error) {
    console.error('Database sync failed:', error);
    throw new Error('Database sync failed. Please try again later.', { cause: error });
  }
}

export async function createOrderInPg(
  newOrder: DirectOrder
): Promise<{ order: DirectOrder; inventory: Record<string, Record<string, VariantStock>> }> {
  try {
    await ensureInitialSeedInPg();
    const normalizedOutletId = normalizeBranchId(newOrder.outletId);

    await db.transaction(async (tx) => {
      await tx
        .insert(orders)
        .values({
          id: newOrder.id,
          createdAtLabel: newOrder.createdAt,
          outletId: normalizedOutletId,
          outletName: newOrder.outletName,
          customerName: newOrder.customerName,
          customerPhone: newOrder.customerPhone,
          deliveryMode: newOrder.deliveryMode,
          address: newOrder.address ?? null,
          notes: newOrder.notes ?? null,
          paymentMethod: newOrder.paymentMethod,
          paymentStatus: newOrder.paymentStatus,
          items: newOrder.items,
          totalQty: newOrder.totalQty,
          totalPrice: newOrder.totalPrice,
          status: newOrder.status,
          readByOutlet: newOrder.readByOutlet,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: orders.id,
          set: {
            status: newOrder.status,
            updatedAt: new Date(),
          },
        });

      for (const item of newOrder.items) {
        const existing = await tx
          .select()
          .from(inventoryItems)
          .where(
            and(
              eq(inventoryItems.outletId, normalizedOutletId),
              eq(inventoryItems.productId, item.productId)
            )
          )
          .limit(1);

        if (existing[0]) {
          const nextStock = Math.max(0, existing[0].stock - item.qty);
          await tx
            .update(inventoryItems)
            .set({ stock: nextStock, updatedAt: new Date() })
            .where(eq(inventoryItems.id, existing[0].id));
        }
      }
    });

    const inventory = await getInventoryMapFromPg();
    return {
      order: { ...newOrder, outletId: normalizedOutletId },
      inventory,
    };
  } catch (error) {
    console.error('Database order creation failed:', error);
    throw new Error('Failed to persist order. Please try again later.', { cause: error });
  }
}

export async function updateOrderStatusInPg(
  orderId: string,
  status: OrderStatus
): Promise<DirectOrder | null> {
  try {
    await ensureInitialSeedInPg();
    const updated = await db
      .update(orders)
      .set({ status, updatedAt: new Date() })
      .where(eq(orders.id, orderId))
      .returning();

    const row = updated[0];
    if (!row) return null;

    return {
      id: row.id,
      createdAt: row.createdAtLabel,
      outletId: row.outletId,
      outletName: row.outletName,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      deliveryMode: row.deliveryMode as DirectOrder['deliveryMode'],
      address: row.address ?? undefined,
      notes: row.notes ?? undefined,
      paymentMethod: row.paymentMethod as DirectOrder['paymentMethod'],
      paymentStatus: row.paymentStatus as DirectOrder['paymentStatus'],
      items: row.items,
      totalQty: row.totalQty,
      totalPrice: row.totalPrice,
      status: row.status as OrderStatus,
      readByOutlet: row.readByOutlet,
    };
  } catch (error) {
    console.error('Database order status update failed:', error);
    throw new Error('Failed to update order status. Please try again later.', { cause: error });
  }
}

export async function updateStockInPg(
  outletId: string,
  productId: string,
  stock: number
): Promise<boolean> {
  try {
    await ensureInitialSeedInPg();
    const normalizedOutletId = normalizeBranchId(outletId);
    const updated = await db
      .update(inventoryItems)
      .set({ stock: Math.max(0, stock), updatedAt: new Date() })
      .where(
        and(
          eq(inventoryItems.outletId, normalizedOutletId),
          eq(inventoryItems.productId, productId)
        )
      )
      .returning();

    return updated.length > 0;
  } catch (error) {
    console.error('Database stock update failed:', error);
    throw new Error('Failed to update stock. Please try again later.', { cause: error });
  }
}

export async function createDispatchInPg(newLog: StockDispatchLog): Promise<StockDispatchLog> {
  try {
    await ensureInitialSeedInPg();
    const normalizedTargetId = normalizeBranchId(newLog.targetOutletId);
    const productMeta = resolveProductMeta(newLog.productName);

    await db.transaction(async (tx) => {
      await tx
        .insert(dispatchLogs)
        .values({
          id: newLog.id,
          timestamp: newLog.timestamp,
          fromOutletOrKitchen: newLog.fromOutletOrKitchen,
          targetOutletId: normalizedTargetId,
          targetOutletName: newLog.targetOutletName,
          productId: productMeta.id,
          productName: newLog.productName,
          quantity: newLog.quantity,
          courierName: newLog.courierName,
          courierPhone: newLog.courierPhone || '',
          status: newLog.status,
          notes: newLog.notes ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: dispatchLogs.id,
          set: { status: newLog.status, updatedAt: new Date() },
        });

      if (newLog.status === 'Selesai & Diterima') {
        const inv = await tx
          .select()
          .from(inventoryItems)
          .where(
            and(
              eq(inventoryItems.outletId, normalizedTargetId),
              eq(inventoryItems.productId, productMeta.id)
            )
          )
          .limit(1);

        if (inv[0]) {
          await tx
            .update(inventoryItems)
            .set({ stock: inv[0].stock + newLog.quantity, updatedAt: new Date() })
            .where(eq(inventoryItems.id, inv[0].id));
        }
      }
    });

    return { ...newLog, targetOutletId: normalizedTargetId };
  } catch (error) {
    console.error('Database dispatch creation failed:', error);
    throw new Error('Failed to create dispatch log. Please try again later.', { cause: error });
  }
}

export async function updateDispatchStatusInPg(
  logId: string,
  status: DispatchStatus
): Promise<StockDispatchLog | null> {
  try {
    await ensureInitialSeedInPg();

    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(dispatchLogs)
        .where(eq(dispatchLogs.id, logId))
        .limit(1);

      const existing = existingRows[0];
      if (!existing) return null;

      const updatedRows = await tx
        .update(dispatchLogs)
        .set({ status, updatedAt: new Date() })
        .where(eq(dispatchLogs.id, logId))
        .returning();

      const updated = updatedRows[0];

      if (status === 'Selesai & Diterima' && existing.status !== 'Selesai & Diterima') {
        const inv = await tx
          .select()
          .from(inventoryItems)
          .where(
            and(
              eq(inventoryItems.outletId, existing.targetOutletId),
              eq(inventoryItems.productId, existing.productId)
            )
          )
          .limit(1);

        if (inv[0]) {
          await tx
            .update(inventoryItems)
            .set({ stock: inv[0].stock + existing.quantity, updatedAt: new Date() })
            .where(eq(inventoryItems.id, inv[0].id));
        }
      }

      return {
        id: updated.id,
        timestamp: updated.timestamp,
        fromOutletOrKitchen: updated.fromOutletOrKitchen,
        targetOutletId: updated.targetOutletId,
        targetOutletName: updated.targetOutletName,
        productName: updated.productName,
        quantity: updated.quantity,
        courierName: updated.courierName,
        courierPhone: updated.courierPhone,
        status: updated.status as DispatchStatus,
        notes: updated.notes ?? undefined,
      };
    });
  } catch (error) {
    console.error('Database dispatch status update failed:', error);
    throw new Error('Failed to update dispatch status. Please try again later.', { cause: error });
  }
}

export async function resetSeedInPg() {
  try {
    await db.delete(orders);
    await db.delete(dispatchLogs);
    await db.delete(inventoryItems);
    seedPromise = null;
    await ensureInitialSeedInPg();
    return await getFullStateFromPg();
  } catch (error) {
    console.error('Database seed reset failed:', error);
    throw new Error('Failed to reset database seed. Please try again later.', { cause: error });
  }
}
