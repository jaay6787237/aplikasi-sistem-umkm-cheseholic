import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core';

export interface OrderItemColumn {
  productId: string;
  productName: string;
  qty: number;
  price: number;
  subtotal: number;
  image?: string;
}

export const outlets = pgTable('outlets', {
  id: text('id').primaryKey(),
  branchCode: varchar('branch_code', { length: 10 }),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  hours: text('hours').notNull(),
  location: text('location').notNull(),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email'),
  username: varchar('username', { length: 100 }),
  name: text('name'),
  passwordHash: text('password_hash'),
  role: varchar('role', { length: 30 }),
  outletId: text('outlet_id').references(() => outlets.id),
  badgeColor: text('badge_color'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  price: integer('price').notNull().default(25000),
  imageUrl: text('image_url').notNull().default(''),
  subtitle: text('subtitle').notNull().default(''),
  description: text('description').notNull().default(''),
  isAvailable: boolean('is_available').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const outletInventory = pgTable(
  'outlet_inventory',
  {
    id: serial('id').primaryKey(),
    outletId: text('outlet_id')
      .references(() => outlets.id)
      .notNull(),
    productId: text('product_id')
      .references(() => products.id)
      .notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    minStockThreshold: integer('min_stock_threshold').notNull().default(5),
    maxCapacity: integer('max_capacity').notNull().default(30),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [unique('uq_outlet_inventory_outlet_product').on(table.outletId, table.productId)]
);

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  orderCode: varchar('order_code', { length: 32 }),
  createdAtLabel: text('created_at_label').notNull(),
  outletId: text('outlet_id')
    .references(() => outlets.id)
    .notNull(),
  outletName: text('outlet_name').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  deliveryMode: text('delivery_mode').notNull(),
  address: text('address'),
  notes: text('notes'),
  paymentMethod: text('payment_method').notNull(),
  paymentStatus: text('payment_status').notNull(),
  items: jsonb('items').$type<OrderItemColumn[]>().notNull(),
  totalQty: integer('total_qty').notNull(),
  totalAmount: integer('total_amount'),
  totalPrice: integer('total_price').notNull(),
  status: text('status').notNull(),
  readByOutlet: boolean('read_by_outlet').notNull().default(false),
  verifiedBy: integer('verified_by').references(() => users.id),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id')
    .references(() => products.id)
    .notNull(),
  productName: text('product_name').notNull().default(''),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull().default(25000),
  subtotal: integer('subtotal').notNull(),
});

export const stockLogs = pgTable('stock_logs', {
  id: serial('id').primaryKey(),
  outletId: text('outlet_id')
    .references(() => outlets.id)
    .notNull(),
  productId: text('product_id')
    .references(() => products.id)
    .notNull(),
  orderId: text('order_id').references(() => orders.id),
  changeAmount: integer('change_amount').notNull(),
  reason: varchar('reason', { length: 32 }).notNull(),
  note: text('note'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const inventoryItems = pgTable('inventory_items', {
  id: text('id').primaryKey(),
  outletId: text('outlet_id')
    .references(() => outlets.id)
    .notNull(),
  productId: text('product_id').notNull(),
  productName: text('product_name').notNull(),
  stock: integer('stock').notNull(),
  minStock: integer('min_stock').notNull(),
  maxStock: integer('max_stock').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const dispatchLogs = pgTable('dispatch_logs', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  fromOutletOrKitchen: text('from_outlet_or_kitchen').notNull(),
  targetOutletId: text('target_outlet_id')
    .references(() => outlets.id)
    .notNull(),
  targetOutletName: text('target_outlet_name').notNull(),
  productId: text('product_id').notNull(),
  productName: text('product_name').notNull(),
  quantity: integer('quantity').notNull(),
  courierName: text('courier_name').notNull(),
  courierPhone: text('courier_phone').notNull().default(''),
  status: text('status').notNull(),
  notes: text('notes'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const outletsRelations = relations(outlets, ({ many }) => ({
  orders: many(orders),
  outletInventory: many(outletInventory),
  inventoryItems: many(inventoryItems),
  dispatchLogs: many(dispatchLogs),
  stockLogs: many(stockLogs),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [orders.outletId],
    references: [outlets.id],
  }),
  verifier: one(users, {
    fields: [orders.verifiedBy],
    references: [users.id],
  }),
  orderItems: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

export const outletInventoryRelations = relations(outletInventory, ({ one }) => ({
  outlet: one(outlets, {
    fields: [outletInventory.outletId],
    references: [outlets.id],
  }),
  product: one(products, {
    fields: [outletInventory.productId],
    references: [products.id],
  }),
}));

export const stockLogsRelations = relations(stockLogs, ({ one }) => ({
  outlet: one(outlets, {
    fields: [stockLogs.outletId],
    references: [outlets.id],
  }),
  product: one(products, {
    fields: [stockLogs.productId],
    references: [products.id],
  }),
  order: one(orders, {
    fields: [stockLogs.orderId],
    references: [orders.id],
  }),
}));
