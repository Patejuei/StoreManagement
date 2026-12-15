import type { Product } from '@/types';

export interface PosCartItem {
    product: Product;
    quantity: number;
    unitPrice: number;
}

export interface PosReceiptData {
    date: string;
    paymentMethod: 'cash' | 'card' | 'transfer' | 'credit';
    payments?: Array<{
        payment_method: 'cash' | 'card' | 'transfer' | 'credit';
        amount: number;
    }>;
    items: Array<{
        name: string;
        quantity: number;
        unitPrice: number;
        discount: number;
        total: number;
    }>;
    subtotal: number;
    totalDiscount: number;
    total: number;
    cashReceived?: number;
    change?: number;
}

export const DENOMINATIONS = [
    { label: '$20.000', value: 20000, type: 'bill' },
    { label: '$10.000', value: 10000, type: 'bill' },
    { label: '$5.000', value: 5000, type: 'bill' },
    { label: '$2.000', value: 2000, type: 'bill' },
    { label: '$1.000', value: 1000, type: 'bill' },
    { label: '$500', value: 500, type: 'coin' },
    { label: '$100', value: 100, type: 'coin' },
    { label: '$50', value: 50, type: 'coin' },
    { label: '$10', value: 10, type: 'coin' },
] as const;
