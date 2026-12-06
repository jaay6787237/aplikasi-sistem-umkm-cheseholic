import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface OrderItemColumn {
  productId: string;
  productName: string;
  qty: number;
  price: number;
  subtotal: number;
  image?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const outlets = pgTable('outlets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  hours: text('hours').notNull(),
  location: text('location').notNull(),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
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
  totalPrice: integer('total_price').notNull(),
  status: text('status').notNull(),
  readByOutlet: boolean('read_by_outlet').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow(),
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
  inventoryItems: many(inventoryItems),
  dispatchLogs: many(dispatchLogs),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  outlet: one(outlets, {
    fields: [orders.outletId],
    references: [outlets.id],
  }),
}));

export const inventoryItemsRelations = relations(inventoryItems, ({ one }) => ({
  outlet: one(outlets, {
    fields: [inventoryItems.outletId],
    references: [outlets.id],
  }),
}));

export const dispatchLogsRelations = relations(dispatchLogs, ({ one }) => ({
  targetOutlet: one(outlets, {
    fields: [dispatchLogs.targetOutletId],
    references: [outlets.id],
  }),
}));
