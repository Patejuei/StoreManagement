import type { User } from './auth';

export interface Product {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    category: string | null;
    description: string | null;
    price: number;
    cost_price?: number;
    stock: number;
    critical_stock: number;
    sku: string | null;
    unit_type?: 'unit' | 'kg' | 'lt';
    image: string | null;
    image_url?: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface SaleSession {
    id: number;
    user_id: number;
    start_date: string;
    end_date: string | null;
    start_cash: number;
    end_cash: number | null;
    total_cash_sales: number;
    total_card_sales: number;
    total_transfer_sales: number;
    total_sales: number;
    created_at: string;
    updated_at: string;
    user?: User;
    sales?: Sale[];
}

export interface Sale {
    id: number;
    product_id: number;
    session_id: number;
    quantity: number;
    price: number;
    payment_method: 'cash' | 'card' | 'transfer' | 'credit';
    total: number;
    sale_date: string;
    created_at: string;
    updated_at: string;
    product?: Product;
    session?: SaleSession;
}

export interface SalePayment {
    id: number;
    sale_order_id: number;
    payment_method: 'cash' | 'card' | 'transfer' | 'credit';
    amount: number;
}

export interface SaleOrderItem {
    id: number;
    sale_order_id: number;
    product_id: number;
    quantity: number;
    unit_price: number;
    unit_cost: number;
    discount: number;
    total: number;
    product?: Product;
}

export interface SaleOrder {
    id: number;
    session_id: number;
    user_id: number;
    receipt_number: string;
    subtotal: number;
    discount_total: number;
    total: number;
    status: 'completed' | 'cancelled';
    cancelled_at: string | null;
    cancellation_reason: string | null;
    sale_date: string;
    user?: { id: number; name: string };
    items?: SaleOrderItem[];
    payments?: SalePayment[];
}

export interface CashMovement {
    id: number;
    session_id: number;
    user_id: number;
    type: 'in' | 'out';
    amount: number;
    reason: string;
    created_at: string;
}

export interface Customer {
    id: number;
    name: string;
    rut: string | null;
    phone: string | null;
    email: string | null;
    credit_limit: number;
    balance: number;
    is_active: boolean;
    payments?: Array<{
        id: number;
        amount: number;
        payment_method: 'cash' | 'card' | 'transfer' | 'credit';
        notes: string | null;
        created_at: string;
    }>;
}

export interface Expense {
    id: number;
    category: 'arriendo' | 'servicios' | 'sueldos' | 'insumos' | 'otros';
    description: string;
    amount: number;
    expense_date: string;
    user?: { id: number; name: string };
}

export interface ProductBatch {
    id: number;
    product_id: number;
    lot_number: string | null;
    expiration_date: string;
    quantity: number;
    product?: { id: number; name: string; sku: string | null };
}

export interface ProductHistory {
    id: number;
    product_id: number;
    stock: number;
    movement_type: string;
    price: number;
    details: string;
    created_at: string;
    updated_at: string;
    product?: Product;
}

export interface ProductSale {
    id: number;
    name: string;
    start_date: string;
    end_date: string | null;
    priority: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    rules?: ProductSaleRule[];
}

export interface ProductSaleRule {
    id: number;
    product_on_sale_id: number;
    product_id: number;
    offer_type: 'percentage' | 'fixed';
    minimal_quantity: number;
    discount_value: number;
    created_at: string;
    updated_at: string;
    product?: Product;
    sale?: ProductSale;
}

export interface Supplier {
    id: number;
    name: string;
    rut: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    contact_person: string | null;
    created_at: string;
    updated_at: string;
    products?: Product[];
    purchases?: Purchase[];
}

export interface Purchase {
    id: number;
    supplier_id: number | null;
    user_id: number;
    invoice_number: string | null;
    total: number;
    purchase_date: string;
    type: 'frequent' | 'external';
    notes: string | null;
    created_at: string;
    updated_at: string;
    supplier?: Supplier;
    user?: User;
    items?: PurchaseItem[];
}

export interface PurchaseItem {
    id: number;
    purchase_id: number;
    product_id: number;
    quantity: number;
    unit_cost: number;
    subtotal: number;
    created_at: string;
    updated_at: string;
    product?: Product;
}

export interface CartItem {
    product: Product;
    quantity: number;
    unitPrice: number;
}

export interface Tenant {
    id: number;
    name: string;
    slug: string;
    created_at: string;
    updated_at: string;
}

export interface PaginatedData<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: Array<{ url: string | null; label: string; active: boolean }>;
}
