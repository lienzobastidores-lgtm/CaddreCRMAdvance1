
import { Client, Quote, QuoteStatus, BastidorType, BastidorShape, DashboardStats, Supplier, SupplierTransaction, Expense, DailyActivityStat, SystemParameters, StockMovement, CostReference, InvoiceCrossCheck, TeamMember, HeatmapData, Notification, JourneyStep, UserActivity } from '../types';
import { calculateQuoteProfitability } from './costs';
import { firebaseService } from './firebase';
import { onSnapshot, collection } from 'firebase/firestore';

const CLIENTS_KEY = 'lienzo_clients';
const QUOTES_KEY = 'lienzo_quotes';
const SUPPLIERS_KEY = 'lienzo_suppliers';
const SUPPLIER_TX_KEY = 'lienzo_supplier_tx';
const EXPENSES_KEY = 'lienzo_expenses';
const PARAMETERS_KEY = 'lienzo_parameters';
const STOCK_KEY = 'lienzo_stock';
const COST_REF_KEY = 'lienzo_cost_refs';
const CROSS_CHECK_KEY = 'lienzo_cross_checks';
const TEAM_KEY = 'lienzo_team';
const NOTIFICATIONS_KEY = 'lienzo_notifications';
const MARKETING_KEY = 'lienzo_marketing_config';
const ACTIVITY_KEY = 'lienzo_user_activity';

// Event name for UI components to listen to
export const SYNC_EVENT = 'lienzo_sync_update';

// Helper for safe storage
const safeSetItem = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value);
    } catch (e: any) {
        if (e.name === 'QuotaExceededError' || e.code === 22) {
            alert("⚠️ ALERTA CRÍTICA: Memoria llena. El navegador no permite guardar más datos locales. Por favor, contacte a soporte o limpie datos antiguos.");
        } else {
            console.error("Error guardando en LocalStorage:", e);
        }
    }
};

// --- REALTIME SYNC SETUP ---
let isSyncing = false;

const setupRealtimeListeners = () => {
    const firestore = firebaseService.getDb();
    if (!firestore || isSyncing) return;
    
    isSyncing = true;
    console.log("📡 Iniciando escuchas en tiempo real...");

    const collectionsToSync = [
        { name: 'clients', key: CLIENTS_KEY },
        { name: 'quotes', key: QUOTES_KEY },
        { name: 'suppliers', key: SUPPLIERS_KEY },
        { name: 'supplier_tx', key: SUPPLIER_TX_KEY },
        { name: 'expenses', key: EXPENSES_KEY },
        { name: 'stock', key: STOCK_KEY },
        { name: 'cost_refs', key: COST_REF_KEY },
        { name: 'cross_checks', key: CROSS_CHECK_KEY },
        { name: 'team', key: TEAM_KEY },
        { name: 'marketing', key: MARKETING_KEY }
    ];

    collectionsToSync.forEach(({ name, key }) => {
        onSnapshot(collection(firestore, name), (snapshot) => {
            if (snapshot.empty) return;
            
            const remoteData = snapshot.docs.map(doc => doc.data());
            
            if (remoteData.length > 0) {
                safeSetItem(key, JSON.stringify(remoteData));
                // CRITICAL: Notify React components that data has changed
                window.dispatchEvent(new Event(SYNC_EVENT));
            }
        }, (error) => {
            console.error(`Error sync ${name}:`, error);
        });
    });
};

// Initialize listeners immediately if connected
setTimeout(setupRealtimeListeners, 2000); // Increased delay slightly to ensure auth loaded


export const db = {
  // Helper to subscribe to changes in components
  subscribeToChanges: (callback: () => void) => {
      window.addEventListener(SYNC_EVENT, callback);
      return () => window.removeEventListener(SYNC_EVENT, callback);
  },

  getClients: (): Client[] => {
    try {
      const stored = localStorage.getItem(CLIENTS_KEY);
      if (stored === null) return [];
      return JSON.parse(stored);
    } catch (e) { return []; }
  },

  getClientById: (id: number): Client | undefined => {
    const clients = db.getClients();
    return clients.find(c => c.id === id);
  },

  saveClient: (client: Client) => {
    const clients = db.getClients();
    const existingIndex = clients.findIndex(c => c.id === client.id);
    if (existingIndex >= 0) {
      clients[existingIndex] = client;
    } else {
      client.id = client.id || Date.now(); 
      client.createdAt = client.createdAt || new Date().toISOString();
      clients.push(client);
    }
    safeSetItem(CLIENTS_KEY, JSON.stringify(clients));
    
    // Cloud Sync
    firebaseService.syncDoc('clients', String(client.id), client);
    
    return client;
  },

  updateClient: (updatedClient: Client) => {
    db.saveClient(updatedClient); // Reuses save logic
  },

  deleteClient: (id: number) => {
    const clients = db.getClients();
    const filtered = clients.filter(c => c.id !== id);
    safeSetItem(CLIENTS_KEY, JSON.stringify(filtered));
    
    // Cloud Sync
    firebaseService.deleteDoc('clients', String(id));
  },

  getQuotes: (): Quote[] => {
    try {
      const stored = localStorage.getItem(QUOTES_KEY);
      if (stored === null) return [];
      return JSON.parse(stored);
    } catch (e) { return []; }
  },

  saveQuote: (quote: Quote) => {
    const quotes = db.getQuotes();
    const existingIndex = quotes.findIndex(q => q.id === quote.id);
    
    if (existingIndex >= 0) {
      quotes[existingIndex] = quote;
    } else {
      let nextId = 1000;
      if (quotes.length > 0) {
         const maxId = Math.max(...quotes.map(q => q.id));
         nextId = maxId >= 1000 ? maxId + 1 : 1000;
      }
      quote.id = nextId;
      quotes.push(quote);
    }
    safeSetItem(QUOTES_KEY, JSON.stringify(quotes));
    
    // Cloud Sync
    firebaseService.syncDoc('quotes', String(quote.id), quote);

    return quote;
  },

  deleteQuote: (id: number) => {
    const quotes = db.getQuotes();
    const filtered = quotes.filter(q => q.id !== id);
    safeSetItem(QUOTES_KEY, JSON.stringify(filtered));
    
    // Cloud Sync
    firebaseService.deleteDoc('quotes', String(id));
  },

  // --- SUPPLIERS & EXPENSES ---

  getSuppliers: (): Supplier[] => {
    try {
        const s = localStorage.getItem(SUPPLIERS_KEY);
        return s ? JSON.parse(s) : [];
    } catch (e) { return []; }
  },

  saveSupplier: (supplier: Supplier) => {
      const list = db.getSuppliers();
      const idx = list.findIndex(s => s.id === supplier.id);
      if (idx >= 0) list[idx] = supplier;
      else {
          supplier.id = supplier.id || Date.now();
          list.push(supplier);
      }
      safeSetItem(SUPPLIERS_KEY, JSON.stringify(list));
      
      // Cloud Sync
      firebaseService.syncDoc('suppliers', String(supplier.id), supplier);
      
      return supplier;
  },

  getSupplierTransactions: (): SupplierTransaction[] => {
      try {
          const s = localStorage.getItem(SUPPLIER_TX_KEY);
          return s ? JSON.parse(s) : [];
      } catch (e) { return []; }
  },

  addSupplierTransaction: (tx: SupplierTransaction) => {
      const txs = db.getSupplierTransactions();
      tx.id = Date.now().toString();
      txs.push(tx);
      safeSetItem(SUPPLIER_TX_KEY, JSON.stringify(txs));
      
      // Cloud Sync Tx
      firebaseService.syncDoc('supplier_tx', tx.id, tx);

      // Update Supplier Balance (Sync handled inside saveSupplier)
      const suppliers = db.getSuppliers();
      const supplier = suppliers.find(s => s.id === tx.supplierId);
      if (supplier) {
          if (tx.type === 'purchase') supplier.balance += tx.amount;
          else supplier.balance -= tx.amount;
          db.saveSupplier(supplier);
      }
      return tx;
  },

  getExpenses: (): Expense[] => {
      try {
          const s = localStorage.getItem(EXPENSES_KEY);
          return s ? JSON.parse(s) : [];
      } catch (e) { return []; }
  },

  saveExpense: (expense: Expense) => {
      const list = db.getExpenses();
      if (!expense.id) expense.id = Date.now().toString();
      list.push(expense);
      safeSetItem(EXPENSES_KEY, JSON.stringify(list));
      
      // Cloud Sync
      firebaseService.syncDoc('expenses', expense.id, expense);
  },
  
  deleteExpense: (id: string) => {
      const list = db.getExpenses();
      const filtered = list.filter(e => e.id !== id);
      safeSetItem(EXPENSES_KEY, JSON.stringify(filtered));
      
      // Cloud Sync
      firebaseService.deleteDoc('expenses', id);
  },

  // --- PARAMETERS & COSTS ---

  getParameters: (): SystemParameters => {
    const defaultParams: SystemParameters = {
      classic: { costoProveedorM2: 5000, costoProveedorLineal: 1200, costoExtraFijo: 0, costoExtraPorcentaje: 0 },
      professional: { costoProveedorM2: 7500, costoProveedorLineal: 1800, costoExtraFijo: 0, costoExtraPorcentaje: 0 },
      box: { costoProveedorM2: 9000, costoProveedorLineal: 2500, costoExtraFijo: 0, costoExtraPorcentaje: 0 },
      orbe: { costoProveedorM2: 12000, costoProveedorLineal: 3000, costoExtraFijo: 0, costoExtraPorcentaje: 0 },
      strategy: { bonificacionBase: 20, bonificacionPromoCuotas: 10, active: true },
      fiscal: { iva: 21, iibb: 3.5, costoTarjeta: 10, active: false }
    };
    try {
      const stored = localStorage.getItem(PARAMETERS_KEY);
      if (!stored) return defaultParams;
      const parsed = JSON.parse(stored);
      return { 
          ...defaultParams, 
          ...parsed, 
          strategy: { ...defaultParams.strategy, ...(parsed.strategy || {}) }, 
          fiscal: { ...defaultParams.fiscal, ...(parsed.fiscal || {}) } 
      };
    } catch (e) { return defaultParams; }
  },

  saveParameters: (params: SystemParameters) => {
    safeSetItem(PARAMETERS_KEY, JSON.stringify(params));
    // Cloud Sync (Single Doc for Params usually, or we can use custom ID)
    firebaseService.syncDoc('system', 'parameters', params);
  },

  getCostReferences: (): CostReference[] => {
      try {
          const s = localStorage.getItem(COST_REF_KEY);
          return s ? JSON.parse(s) : [];
      } catch (e) { return []; }
  },

  saveCostReference: (ref: CostReference) => {
      const list = db.getCostReferences();
      const existingIdIndex = list.findIndex(r => r.id === ref.id);
      
      if (existingIdIndex >= 0) {
          list[existingIdIndex] = ref;
      } else {
          if (!ref.id) ref.id = Date.now().toString();
          list.push(ref);
      }
      safeSetItem(COST_REF_KEY, JSON.stringify(list));
      
      // Cloud Sync
      firebaseService.syncDoc('cost_refs', ref.id, ref);
  },

  updateCostReference: (ref: CostReference) => db.saveCostReference(ref),

  deleteCostReference: (id: string) => {
      try {
        const list = db.getCostReferences();
        const filtered = list.filter(r => String(r.id) !== String(id));
        safeSetItem(COST_REF_KEY, JSON.stringify(filtered));
        // Cloud Sync
        firebaseService.deleteDoc('cost_refs', id);
      } catch(e) {}
  },

  // --- STOCK MANAGEMENT ---

  getStockMovements: (): StockMovement[] => {
      try {
          const s = localStorage.getItem(STOCK_KEY);
          return s ? JSON.parse(s) : [];
      } catch(e) { return []; }
  },

  addStockMovement: (movement: StockMovement) => {
      const list = db.getStockMovements();
      list.push(movement);
      safeSetItem(STOCK_KEY, JSON.stringify(list));
      // Cloud Sync
      firebaseService.syncDoc('stock', movement.id, movement);
      return movement;
  },

  deleteStockMovement: (id: string) => {
      const list = db.getStockMovements();
      const filtered = list.filter(m => m.id !== id);
      safeSetItem(STOCK_KEY, JSON.stringify(filtered));
      // Cloud Sync
      firebaseService.deleteDoc('stock', id);
  },

  // --- CROSS CHECK MANAGEMENT ---

  getCrossChecks: (): InvoiceCrossCheck[] => {
      try {
          const s = localStorage.getItem(CROSS_CHECK_KEY);
          return s ? JSON.parse(s) : [];
      } catch(e) { return []; }
  },

  saveCrossCheck: (check: InvoiceCrossCheck) => {
      const list = db.getCrossChecks();
      const existingIndex = list.findIndex(c => c.id === check.id);
      if (existingIndex >= 0) {
          list[existingIndex] = check;
      } else {
          list.push(check);
      }
      safeSetItem(CROSS_CHECK_KEY, JSON.stringify(list));
      // Cloud Sync
      firebaseService.syncDoc('cross_checks', check.id, check);
  },

  deleteCrossCheck: (id: string) => {
      try {
        const s = localStorage.getItem(CROSS_CHECK_KEY);
        if (!s) return;
        const list: InvoiceCrossCheck[] = JSON.parse(s);
        const filtered = list.filter(c => String(c.id) !== String(id));
        safeSetItem(CROSS_CHECK_KEY, JSON.stringify(filtered));
        // Cloud Sync
        firebaseService.deleteDoc('cross_checks', id);
      } catch(e) {}
  },

  // --- TEAM MANAGEMENT ---
  
  getTeamMembers: (): TeamMember[] => {
    try {
      const s = localStorage.getItem(TEAM_KEY);
      return s ? JSON.parse(s) : [];
    } catch (e) { return []; }
  },

  saveTeamMember: (member: TeamMember) => {
    const list = db.getTeamMembers();
    const existingIdx = list.findIndex(m => String(m.id) === String(member.id));
    if (existingIdx >= 0) {
      list[existingIdx] = member;
    } else {
      list.push(member);
    }
    safeSetItem(TEAM_KEY, JSON.stringify(list));
    // Cloud Sync
    firebaseService.syncDoc('team', member.id, member);
    return member;
  },

  deleteTeamMember: (id: string) => {
    const list = db.getTeamMembers();
    const filtered = list.filter(m => String(m.id) !== String(id));
    safeSetItem(TEAM_KEY, JSON.stringify(filtered));
    // Cloud Sync
    firebaseService.deleteDoc('team', id);
  },
  
  getTeamMemberByEmail: (email: string): TeamMember | undefined => {
      const list = db.getTeamMembers();
      return list.find(m => m.email.toLowerCase() === email.toLowerCase());
  },

  // --- NOTIFICATIONS SYSTEM ---

  getNotifications: (userEmail: string): Notification[] => {
      try {
          const s = localStorage.getItem(NOTIFICATIONS_KEY);
          if (!s) return [];
          const all: Notification[] = JSON.parse(s);
          return all.filter(n => n.toUserEmail.toLowerCase() === userEmail.toLowerCase());
      } catch(e) { return []; }
  },

  addNotification: (notification: Notification) => {
      try {
          const s = localStorage.getItem(NOTIFICATIONS_KEY);
          const all: Notification[] = s ? JSON.parse(s) : [];
          all.push(notification);
          safeSetItem(NOTIFICATIONS_KEY, JSON.stringify(all));
          // Notifications can skip cloud for now to save writes
      } catch(e) { console.error(e); }
  },

  markNotificationsRead: (userEmail: string) => {
      try {
          const s = localStorage.getItem(NOTIFICATIONS_KEY);
          if (!s) return;
          let all: Notification[] = JSON.parse(s);
          all = all.map(n => {
              if (n.toUserEmail.toLowerCase() === userEmail.toLowerCase()) {
                  return { ...n, read: true };
              }
              return n;
          });
          safeSetItem(NOTIFICATIONS_KEY, JSON.stringify(all));
      } catch(e) { console.error(e); }
  },

  // --- MARKETING CONFIGURATION ---
  
  getMarketingConfig: (): JourneyStep[] | null => {
      try {
          const s = localStorage.getItem(MARKETING_KEY);
          return s ? JSON.parse(s) : null;
      } catch(e) { return null; }
  },

  saveMarketingConfig: (steps: JourneyStep[]) => {
      safeSetItem(MARKETING_KEY, JSON.stringify(steps));
      // Cloud Sync
      firebaseService.syncDoc('marketing', 'config', { steps });
  },

  // --- TELEMETRY / ACTIVITY LOGGING ---

  getUserActivity: (email?: string): UserActivity[] => {
      try {
          const s = localStorage.getItem(ACTIVITY_KEY);
          const all: UserActivity[] = s ? JSON.parse(s) : [];
          if (email) {
              return all.filter(a => a.email.toLowerCase() === email.toLowerCase());
          }
          return all;
      } catch (e) { return []; }
  },

  logUserActivity: (email: string, clicksToAdd: number) => {
      if (clicksToAdd === 0) return;
      try {
          const s = localStorage.getItem(ACTIVITY_KEY);
          let all: UserActivity[] = s ? JSON.parse(s) : [];
          
          const now = new Date();
          const dateStr = now.toISOString().split('T')[0];
          const hour = now.getHours();

          const existingIdx = all.findIndex(a => 
              a.email.toLowerCase() === email.toLowerCase() && 
              a.date === dateStr && 
              a.hour === hour
          );

          if (existingIdx >= 0) {
              all[existingIdx].actionsCount += clicksToAdd;
          } else {
              all.push({ email: email, date: dateStr, hour: hour, actionsCount: clicksToAdd });
          }
          
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          all = all.filter(a => new Date(a.date) > thirtyDaysAgo);

          safeSetItem(ACTIVITY_KEY, JSON.stringify(all));
      } catch (e) { console.error("Telemetry Error", e); }
  },

  // --- SYSTEM UTILS ---

  resetDB: () => {
    localStorage.clear();
    window.location.reload();
  },

  clearAllData: () => {
    safeSetItem(CLIENTS_KEY, JSON.stringify([]));
    safeSetItem(QUOTES_KEY, JSON.stringify([]));
    safeSetItem(SUPPLIERS_KEY, JSON.stringify([]));
    safeSetItem(SUPPLIER_TX_KEY, JSON.stringify([]));
    safeSetItem(EXPENSES_KEY, JSON.stringify([]));
    safeSetItem(STOCK_KEY, JSON.stringify([]));
    safeSetItem(COST_REF_KEY, JSON.stringify([]));
    safeSetItem(CROSS_CHECK_KEY, JSON.stringify([]));
    safeSetItem(TEAM_KEY, JSON.stringify([]));
    safeSetItem(NOTIFICATIONS_KEY, JSON.stringify([]));
    safeSetItem(MARKETING_KEY, JSON.stringify([]));
    safeSetItem(ACTIVITY_KEY, JSON.stringify([]));
    window.location.reload();
  },
  
  getDashboardStats: (): DashboardStats => {
    const quotes = db.getQuotes();
    const clients = db.getClients();
    const suppliers = db.getSuppliers();
    const costRefs = db.getCostReferences(); 
    
    const totalSales = quotes
      .filter(q => q.estado === QuoteStatus.ACCEPTED)
      .reduce((acc, q) => acc + q.total, 0);
      
    const pendingQuotes = quotes.filter(q => q.estado === QuoteStatus.PENDING).length;
    
    let classicStandardCount = 0;
    let proStandardCount = 0;
    let boxCount = 0;
    let orbeCount = 0;
    let totalBastidoresSold = 0; 

    let totalProfit = 0; 
    let totalRevenueWithProfit = 0; 

    const locationCounts: Record<string, number> = {};
    const dimensionCounts: Record<string, number> = {};
    const monthlySales: Record<string, {sales: number, count: number, profit: number}> = {};

    const salesDates = [...new Set(quotes.filter(q => q.estado === QuoteStatus.ACCEPTED).map(q => q.fecha.split('T')[0]))].sort((a,b) => new Date(b).getTime() - new Date(a).getTime());
    let streak = 0;
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    let checkDate = new Date();
    if (salesDates.includes(today)) {
        streak = 1;
        checkDate.setDate(checkDate.getDate() - 1);
    } else if (salesDates.includes(yesterday)) {
        streak = 0; 
        checkDate.setDate(checkDate.getDate() - 1); 
    } else {
        streak = 0;
    }
    if (streak > 0 || (streak === 0 && salesDates.includes(yesterday))) {
        let currentCheck = checkDate.toISOString().split('T')[0];
        while (salesDates.includes(currentCheck)) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
            currentCheck = checkDate.toISOString().split('T')[0];
        }
    }

    const heatmap: Record<string, { morning: number, afternoon: number, evening: number }> = {
        'Lunes': { morning: 0, afternoon: 0, evening: 0 },
        'Martes': { morning: 0, afternoon: 0, evening: 0 },
        'Miércoles': { morning: 0, afternoon: 0, evening: 0 },
        'Jueves': { morning: 0, afternoon: 0, evening: 0 },
        'Viernes': { morning: 0, afternoon: 0, evening: 0 },
        'Sábado': { morning: 0, afternoon: 0, evening: 0 },
        'Domingo': { morning: 0, afternoon: 0, evening: 0 },
    };
    const daysMap = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

    const stock = db.getStockMovements();
    const inventory: Record<string, number> = {};
    stock.forEach(m => {
        const key = `${m.width}x${m.height}`;
        if (!inventory[key]) inventory[key] = 0;
        if (m.type === 'IN') inventory[key] += m.quantity;
        else inventory[key] -= m.quantity;
    });
    const soldDims90Days = new Set<string>();
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    quotes.forEach(q => {
        const calc = calculateQuoteProfitability(q.items, q.descuentoGlobal, q.costoEnvio, q.freeShipping || false, costRefs);
        const qProfit = calc.netProfit;
        const qDate = new Date(q.fecha);

        if (q.estado === QuoteStatus.ACCEPTED) {
            totalProfit += qProfit;
            totalRevenueWithProfit += q.total;

            const date = new Date(q.fecha);
            const displayLabel = date.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
            
            if (!monthlySales[displayLabel]) monthlySales[displayLabel] = { sales: 0, count: 0, profit: 0 };
            monthlySales[displayLabel].sales += q.total;
            monthlySales[displayLabel].count += 1;
            monthlySales[displayLabel].profit += qProfit;

            q.items.forEach(i => {
                totalBastidoresSold += i.cantidad;
                if (qDate > ninetyDaysAgo) {
                    const dimKey = `${i.ancho}x${i.alto}`;
                    soldDims90Days.add(dimKey);
                }
            });

            const dayName = daysMap[qDate.getDay()];
            const hour = qDate.getHours();
            if (heatmap[dayName]) {
                if (hour >= 8 && hour < 13) heatmap[dayName].morning++;
                else if (hour >= 13 && hour < 18) heatmap[dayName].afternoon++;
                else if (hour >= 18 && hour < 23) heatmap[dayName].evening++;
            }
        }

        q.items.forEach(i => {
            if (i.forma === BastidorShape.BOX) boxCount += i.cantidad;
            else if (i.forma === BastidorShape.CIRCULAR) orbeCount += i.cantidad;
            else if (i.tipo === BastidorType.CLASSIC) classicStandardCount += i.cantidad;
            else proStandardCount += i.cantidad;
            const dimKey = i.forma === BastidorShape.CIRCULAR ? `Ø ${i.ancho}` : `${i.ancho}x${i.alto}`;
            dimensionCounts[dimKey] = (dimensionCounts[dimKey] || 0) + i.cantidad;
        });
    });

    const deadStockList = Object.keys(inventory).filter(dim => inventory[dim] > 0 && !soldDims90Days.has(dim));

    const pendingCollection = quotes
        .filter(q => q.estado === QuoteStatus.PENDING || q.estado === QuoteStatus.SENT)
        .reduce((acc, q) => acc + q.total, 0);
    const supplierDebt = suppliers.reduce((acc, s) => acc + (s.balance > 0 ? s.balance : 0), 0);

    clients.forEach(client => {
        if (client.localidad && client.localidad.trim().length > 0) {
            const loc = client.localidad.trim(); 
            const key = loc.charAt(0).toUpperCase() + loc.slice(1);
            locationCounts[key] = (locationCounts[key] || 0) + 1;
        }
    });

    const salesByLocation = Object.entries(locationCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a,b) => b.count - a.count);

    const salesByDimension = Object.entries(dimensionCounts)
      .map(([label, count]) => ({ label, count }))
      .sort((a,b) => b.count - a.count)
      .slice(0, 10); 

    const monthlyStats = Object.entries(monthlySales)
      .map(([month, data]) => ({ month, sales: data.sales, count: data.count, profit: data.profit }))
      .reverse(); 

    const counts = [
        { name: 'Classic', val: classicStandardCount },
        { name: 'Profesional', val: proStandardCount },
        { name: 'Box', val: boxCount },
        { name: 'Orbe', val: orbeCount }
    ];
    counts.sort((a,b) => b.val - a.val);
    const bestSeller = counts[0].val > 0 ? counts[0].name : '-';
    const averageMargin = totalRevenueWithProfit > 0 ? (totalProfit / totalRevenueWithProfit) * 100 : 0;

    const dailyActivity: DailyActivityStat[] = [];
    const todayObj = new Date();
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(todayObj.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        const displayDate = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
        const quotesCount = quotes.filter(q => q.fecha.startsWith(dateStr)).length;
        const newClientsCount = clients.filter(c => c.createdAt && c.createdAt.startsWith(dateStr)).length;
        dailyActivity.push({ date: displayDate, quotesCount, newClientsCount });
    }

    const salesHeatmap: HeatmapData[] = Object.entries(heatmap).map(([day, counts]) => ({
        day,
        morning: counts.morning,
        afternoon: counts.afternoon,
        evening: counts.evening
    }));

    return {
        totalSales,
        pendingQuotes,
        totalClients: clients.length,
        bestSeller,
        totalProfit,
        averageMargin,
        totalBastidoresSold,
        salesStreak: streak,
        cashFlowProjection: { pendingCollection, supplierDebt },
        deadStock: deadStockList,
        salesHeatmap,
        classicStandardCount,
        proStandardCount,
        boxCount,
        orbeCount,
        monthlyStats,
        salesByLocation,
        salesByDimension,
        dailyActivity,
        allQuotes: quotes
    };
  }
};
