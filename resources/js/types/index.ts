import type { Auth } from './auth';

export type * from './auth';
export type * from './models';
export type * from './navigation';
export type * from './ui';

export interface SharedData {
    name: string;
    auth: Auth;
    sidebarOpen: boolean;
    current_tenant?: string;
    flash?: {
        success?: string | null;
        error?: string | null;
    };
    [key: string]: unknown;
}
