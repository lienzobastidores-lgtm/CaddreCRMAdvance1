
export enum BastidorType {
  CLASSIC = 'Classic',
  PROFESSIONAL = 'Profesional'
}

export enum BastidorShape {
  STANDARD = 'Estándar',
  BOX = 'Cajón',
  CIRCULAR = 'Circular'
}

export enum QuoteStatus {
  PENDING = 'Pendiente',
  SENT = 'Enviada',
  ACCEPTED = 'Aceptada',
  REJECTED = 'Rechazada'
}

// NEW: Production Workflow Status
export enum ProductionStatus {
  QUEUED = 'En Cola',
  IN_PROGRESS = 'En Producción',
  PACKED = 'Embalado',
  READY_DISPATCH = 'Listo p/ Despachar',
  DISPATCHED = 'Despachado',
  DELIVERED = 'Entregado'
}

export interface Task {
  id: string;
  clientId: number;
  title: string;
  startDate: string;
  endDate: string;
  completed: boolean;
  createdAt: string;
}

export interface Client {
  id: number;
  sellerId?: string; // NEW: Track who created/owns the client
  nombre: string;
  apellido: string;
  dni: string;       
  direccion: string; 
  email: string;
  telefono: string;
  localidad: string;
  rating?: number; 
  notas: ClientNote[]; 
  tasks?: Task[]; 
  createdAt: string;
  lastContactDate?: string; // For general Marketing
  
  // NEW: Customer Journey (Nurturing)
  isInJourney?: boolean; // Is the client active in the sequence?
  journeyStage?: number; // 0 (Start), 1 (Day 1), 2 (Day 3), etc.
  lastJourneyEmailDate?: string; // When was the last sequence email sent?
  
  // NEW: Bulk Promo Tracking
  lastPromoSentDate?: string; // When was the last bulk promo sent?
}

export interface ClientNote {
  id: string;
  date: string;
  text: string;
  author: string;
  isSystem?: boolean; // NEW: To distinguish auto-logs
}

export interface QuoteItem {
  id: string;
  ancho: number;
  alto: number;
  tipo: BastidorType;
  forma: BastidorShape;
  tela: string; 
  cantidad: number;
  precioUnitario: number;
  subtotal: number; 
}

export interface Quote {
  id: number;
  clientId: number;
  sellerId?: string; 
  fecha: string;
  items: QuoteItem[];
  descuentoGlobal: number; // Used for extra manual discount
  costoEnvio: number;
  freeShipping?: boolean; 
  deliveryLocation?: string;
  total: number;
  estado: QuoteStatus;
  // NEW: Production Status (Optional, only for accepted quotes)
  productionStatus?: ProductionStatus;
  observaciones: string;
  pdfUrl?: string;
  trackingNumber?: string; // NEW: Tracking number for dispatch
  
  // Payment Strategy Fields
  paymentMode?: 'cash' | 'installments'; // 'cash' (Green Box) or 'installments' (Blue Box)
  installments?: number; // 3, 6, 9, 12
  
  // Profitability Fields (Internal)
  estimatedCost?: number; 
  netProfit?: number;
  profitMargin?: number;
}

// Stats types
export interface MonthlyStat {
  month: string; 
  sales: number;
  count: number;
  profit?: number; 
}

export interface LocationStat {
  name: string;
  count: number;
}

export interface DimensionStat {
  label: string; 
  count: number;
}

export interface DailyActivityStat {
    date: string;
    quotesCount: number;
    newClientsCount: number;
}

export interface HeatmapData {
    day: string; // "Lunes", "Martes"...
    morning: number; // 08-12
    afternoon: number; // 13-17
    evening: number; // 18-22
}

export interface DashboardStats {
  totalSales: number;
  pendingQuotes: number;
  totalClients: number;
  bestSeller: string;
  
  // Profitability Stats
  totalProfit: number;
  averageMargin: number;

  // Gamification & Seller Specific
  totalBastidoresSold: number;
  salesStreak: number; 

  // Admin Specific
  cashFlowProjection: { pendingCollection: number, supplierDebt: number };
  deadStock: string[]; 
  salesHeatmap: HeatmapData[];

  // Detailed Product Counts
  classicStandardCount: number;
  proStandardCount: number;
  boxCount: number;
  orbeCount: number;

  // New detailed stats
  monthlyStats: MonthlyStat[];
  salesByLocation: LocationStat[];
  salesByDimension: DimensionStat[];
  dailyActivity: DailyActivityStat[];
  allQuotes: Quote[]; 
}

export interface DailyStat {
  date: string;
  amount: number;
  quotes: number;
}

export interface ProductStat {
  name: string;
  value: number;
}

// --- NEW FINANCIAL TYPES ---

export interface Expense {
  id: string;
  date: string;
  category: 'Transporte' | 'Impuestos' | 'Servicios' | 'Insumos' | 'Sueldos' | 'Varios';
  description: string;
  amount: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact: string;
  category: string;
  balance: number; 
  notes: string;
}

export interface SupplierTransaction {
  id: string;
  supplierId: number;
  date: string;
  type: 'purchase' | 'payment'; 
  amount: number;
  description: string;
}

// --- STOCK & INVENTORY ---

export interface StockMovement {
  id: string;
  date: string;
  width: number;
  height: number;
  quantity: number; 
  type: 'IN' | 'OUT';
  note?: string;
}

// --- UPDATED PARAMETERS FOR OUTSOURCING ---

export interface ProductCostParams {
  costoProveedorM2: number;       
  costoProveedorLineal: number;   
  costoExtraFijo: number;         
  costoExtraPorcentaje: number;   
}

export interface CostReference {
  id: string;
  width: number;
  height: number;
  linea: string; 
  costoProveedor: number;
  costoExtra: number;
  precioVenta: number;
  updatedAt: string;
}

export interface SystemParameters {
  classic: ProductCostParams;
  professional: ProductCostParams;
  box: ProductCostParams;
  orbe: ProductCostParams;
  strategy: {
    bonificacionBase: number; // % Cash Discount
    bonificacionPromoCuotas: number; // % Promo Quotas Discount
    active: boolean; 
  };
  fiscal: {
    iva: number;
    iibb: number;
    costoTarjeta: number; // Moved here
    active: boolean; 
  };
}

// --- CROSS CHECK TYPES ---

export interface CrossCheckItem {
  id: string;
  width: number;
  height: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface InvoiceCrossCheck {
  id: string;
  date: string;
  supplierId: number;
  transactionId: string; 
  invoiceNumber: string; 
  expectedTotal: number; 
  calculatedTotal: number; 
  difference: number;
  items: CrossCheckItem[];
}

// --- TEAM & SUPPORT TYPES (NEW) ---

export type TeamRole = 'Vendedor' | 'Administrativo' | 'Logística' | 'Depósito' | 'Embalaje' | 'Ventas Marketing' | 'Gerencia' | 'Dueño';

export interface CommissionTier {
  id: string;
  fromAmount: number;
  toAmount: number;
  percentage: number;
}

export interface PaymentRecord {
    id: string;
    date: string;
    type: 'payment' | 'advance'; 
    amount: number;
    note: string;
}

export interface TeamMember {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: TeamRole;
  isActive: boolean;
  joinedAt: string;
  password?: string; 
  // Specific for Sellers
  commissionScale?: CommissionTier[];
  payments?: PaymentRecord[]; 
  isProfileComplete?: boolean; 
}

// --- TELEMETRY / ACTIVITY LOG ---
export interface UserActivity {
    date: string; // YYYY-MM-DD
    hour: number; // 0-23
    email: string;
    actionsCount: number; // Clicks or interactions
}

// --- MARKETING CONFIG TYPES ---
export interface JourneyStep {
    id: string;
    stage: number;
    dayOffset: number;
    title: string;
    subject: string;
    body: string;
    attachmentNote?: string; // Hint for the user to attach something
}

// --- NOTIFICATIONS (NEW) ---
export interface Notification {
  id: string;
  toUserEmail: string; // Target user email
  fromUser: string; // Name of sender
  message: string;
  date: string;
  read: boolean;
  type: 'mention' | 'system';
  link?: string; // Optional link to client or quote
}

declare global {
  interface Window {
    jspdf: any;
  }
}