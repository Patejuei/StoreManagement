import { Link, usePage } from '@inertiajs/react';
import {
    LayoutGrid,
    ShoppingCart,
    Package,
    Truck,
    FileBarChart,
    Tags,
    House,
    Users,
    ReceiptText,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavFooter } from '@/components/nav-footer';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import type { NavItem, SharedData } from '@/types';

const footerNavItems: NavItem[] = [
    {
        title: 'Volver a Fluxotec',
        href: 'https://fluxotec.cl',
        icon: House,
    },
];

export function AppSidebar() {
    const { current_tenant, auth } = usePage<SharedData>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const role = auth.user?.role;
    const isSuperAdmin = Boolean(auth.user?.is_super_admin);
    const isOwnerOrManager =
        isSuperAdmin || role === 'owner' || role === 'manager';
    const canPosAndCustomers = isOwnerOrManager || role === 'cashier';
    const canPurchases = isOwnerOrManager || role === 'warehouse';

    const mainNavItems: NavItem[] = [
        {
            title: 'Dashboard',
            href: `${tenantPrefix}/dashboard`,
            icon: LayoutGrid,
        },
        ...(canPosAndCustomers
            ? [
                  {
                      title: 'Punto de Venta',
                      href: `${tenantPrefix}/pos`,
                      icon: ShoppingCart,
                  },
              ]
            : []),
        {
            title: 'Inventario',
            href: `${tenantPrefix}/inventory`,
            icon: Package,
        },
        ...(canPurchases
            ? [
                  {
                      title: 'Compras',
                      href: `${tenantPrefix}/purchases`,
                      icon: Truck,
                  },
              ]
            : []),
        ...(isOwnerOrManager
            ? [
                  {
                      title: 'Reportes',
                      href: `${tenantPrefix}/reports`,
                      icon: FileBarChart,
                  },
                  {
                      title: 'Ofertas',
                      href: `${tenantPrefix}/offers`,
                      icon: Tags,
                  },
              ]
            : []),
        ...(canPosAndCustomers
            ? [
                  {
                      title: 'Clientes',
                      href: `${tenantPrefix}/customers`,
                      icon: Users,
                  },
              ]
            : []),
        ...(isOwnerOrManager
            ? [
                  {
                      title: 'Gastos',
                      href: `${tenantPrefix}/expenses`,
                      icon: ReceiptText,
                  },
              ]
            : []),
    ];

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={`${tenantPrefix}/dashboard`}>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <NavMain items={mainNavItems} />
            </SidebarContent>

            <SidebarFooter>
                <NavFooter items={footerNavItems} className="mt-auto" />
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
