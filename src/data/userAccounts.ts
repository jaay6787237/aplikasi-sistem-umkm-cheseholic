/**
 * Cheeseholic Staff & Branch Account Directory (Public Metadata Only)
 * Passwords are never stored or verified on the client — all authentication
 * runs server-side via POST /api/auth/login with scrypt verification.
 */

export interface UserAccount {
  id: string;
  username: string;
  name: string;
  role: 'outlet' | 'kitchen' | 'admin';
  outletId?: string;
  locationDesc?: string;
  badgeColor: string;
}

export const CHEESEHOLIC_ACCOUNTS: UserAccount[] = [
  {
    id: 'acc-kitchen',
    username: 'dapur.pusat',
    name: 'Pusat Produksi (Dapur Utama)',
    role: 'kitchen',
    locationDesc: 'Dapur Utama Baking & Pengiriman Batch via Driver Online',
    badgeColor: 'bg-amber-600 text-white',
  },
  {
    id: 'acc-kedaton',
    username: 'outlet.kedaton',
    name: 'Outlet Kedaton',
    role: 'outlet',
    outletId: 'kedaton',
    locationDesc: 'Seberang Eiger / Bebek H.Slamet, Jl. ZA. Pagar Alam',
    badgeColor: 'bg-emerald-600 text-white',
  },
  {
    id: 'acc-pahoman',
    username: 'outlet.pahoman',
    name: 'Outlet Pahoman',
    role: 'outlet',
    outletId: 'pahoman',
    locationDesc: 'Depan Kolam Renang / Stadion Pahoman, Jl. Way Lubuk',
    badgeColor: 'bg-[#311309] text-white',
  },
  {
    id: 'acc-uin',
    username: 'outlet.uin',
    name: 'Outlet UIN Sukarame',
    role: 'outlet',
    outletId: 'uin-sukarame',
    locationDesc: 'Seberang Geprek Masboy Vol.6, Jl. Endro Suratmin',
    badgeColor: 'bg-purple-600 text-white',
  },
  {
    id: 'acc-korpri',
    username: 'outlet.korpri',
    name: 'Outlet Korpri',
    role: 'outlet',
    outletId: 'korpri',
    locationDesc: 'Samping Tiara Parfum, Jl. Ryacudu, Korpri',
    badgeColor: 'bg-blue-600 text-white',
  },
  {
    id: 'acc-navara',
    username: 'outlet.navara',
    name: 'Outlet Navara',
    role: 'outlet',
    outletId: 'navara',
    locationDesc: 'Navara Foodpark / Navara Citypark',
    badgeColor: 'bg-[#311309] text-white',
  },
  {
    id: 'acc-admin',
    username: 'admin.pusat',
    name: 'Admin Pusat & Management',
    role: 'admin',
    locationDesc: 'Akses Monitoring Terpusat Seluruh Cabang & Dapur',
    badgeColor: 'bg-[#311309] text-[#FFC700]',
  },
];
