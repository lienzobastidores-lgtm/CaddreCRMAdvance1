import React, { useMemo, useState, useEffect } from 'react';
import { db, SYNC_EVENT } from '../services/db';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, Legend } from 'recharts';
import { DollarSign, ShoppingCart, Users, TrendingUp, Trash2, ArrowLeft, MapPin, Ruler, AlertTriangle, Filter, Calendar, Zap, Award, Edit2, Check, ChevronLeft, ChevronRight, Download, Clock, Send, X, XCircle, CheckCircle2, Wallet, Package, Flame, Archive } from 'lucide-react';
import { QuoteStatus, Quote, TeamMember } from '../types';
import { exportToCSV } from '../services/exportUtils';
import { auth } from '../services/auth';

type DashboardView = 'overview' | 'sales' | 'quotes_status' | 'clients' | 'products' | 'wallet';

const Dashboard: React.FC = () => {
  const [view, setView] = useState<DashboardView>('overview');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [refresh, setRefresh] = useState(0); // State to force re-render on sync
  const stats = useMemo(() => db.getDashboardStats(), [view, refresh]); // Depend on refresh
  
  // --- USER & COMMISSION STATE ---
  const userRole = auth.getCurrentRole();
  const [currentUserMember, setCurrentUserMember] = useState<TeamMember | undefined>(undefined);

  // --- SELLER DASHBOARD STATE ---
  const [detailFilter, setDetailFilter] = useState<QuoteStatus | null>(null);
  
  // --- MONEY TARGET STATE (Sales Bar) ---
  const [monthlyTarget, setMonthlyTarget] = useState<number>(() => {
    const saved = localStorage.getItem('lienzo_monthly_target_money');
    return saved ? parseInt(saved) : 5000000; 
  });
  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const [tempTarget, setTempTarget] = useState<string>(monthlyTarget.toString());

  // --- UNIT TARGET STATE (Admin Only - Bastidores Vendidos) ---
  const [unitTarget, setUnitTarget] = useState<number>(() => {
      const saved = localStorage.getItem('lienzo_monthly_target_units');
      return saved ? parseInt(saved) : 500;
  });
  const [isEditingUnitTarget, setIsEditingUnitTarget] = useState(false);
  const [tempUnitTarget, setTempUnitTarget] = useState<string>(unitTarget.toString());

  // --- DAILY DASHBOARD STATE ---
  const [dailyDashboardDate, setDailyDashboardDate] = useState(new Date());

  const COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981', '#ef4444', '#6366f1'];

  useEffect(() => {
      const user = auth.getUser();
      if (user) {
          const member = db.getTeamMemberByEmail(user.email);
          setCurrentUserMember(member);
      }
      
      // Listen for Cloud Sync
      const unsubscribe = db.subscribeToChanges(() => {
          setRefresh(prev => prev + 1);
      });
      return unsubscribe;
  }, []);

  // --- HELPER COMPONENT FOR EMPTY CHARTS ---
  const EmptyChartState = ({ text }: { text: string }) => (
    <div className="h-full w-full flex flex-col items-center justify-center text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
       <p className="text-sm font-medium">{text}</p>
    </div>
  );

  const getClientName = (id: number) => {
    const client = db.getClientById(id);
    return client ? `${client.nombre} ${client.apellido}` : 'Desconocido';
  };

  const handleSaveTarget = () => {
      const val = parseInt(tempTarget);
      if (val > 0) {
          setMonthlyTarget(val);
          localStorage.setItem('lienzo_monthly_target_money', val.toString());
          setIsEditingTarget(false);
      }
  };

  const handleSaveUnitTarget = () => {
      const val = parseInt(tempUnitTarget);
      if (val > 0) {
          setUnitTarget(val);
          localStorage.setItem('lienzo_monthly_target_units', val.toString());
          setIsEditingUnitTarget(false);
      }
  };

  const handleExportSales = () => {
      const salesData = stats.allQuotes
        .filter(q => q.estado === QuoteStatus.ACCEPTED)
        .map(q => ({
            ID: q.id,
            Fecha: new Date(q.fecha).toLocaleDateString(),
            Cliente: getClientName(q.clientId),
            Total: q.total,
            Items: q.items.length,
            Envio: q.costoEnvio,
            Descuento: q.descuentoGlobal + '%',
            Rentabilidad: q.netProfit ? q.netProfit.toFixed(2) : 0
        }));
      
      exportToCSV(salesData, 'Ventas_Historicas_Lienzo', [
          { header: 'ID', key: 'ID' },
          { header: 'Fecha', key: 'Fecha' },
          { header: 'Cliente', key: 'Cliente' },
          { header: 'Total ($)', key: 'Total' },
          { header: 'Items', key: 'Items' },
          { header: 'Envío', key: 'Envio' },
          { header: 'Desc', key: 'Descuento' },
          { header: 'Rentabilidad (Est)', key: 'Rentabilidad' }
      ]);
  };

  // --- COMMISSION CALCULATION ---
  const calculateCommission = (salesAmount: number) => {
      if (!currentUserMember || !currentUserMember.commissionScale || currentUserMember.commissionScale.length === 0) {
          return { pct: 0, amount: 0, nextTier: null, totalPaid: 0 };
      }
      const sortedTiers = [...currentUserMember.commissionScale].sort((a,b) => b.fromAmount - a.fromAmount);
      const currentTier = sortedTiers.find(t => salesAmount >= t.fromAmount);
      const pct = currentTier ? currentTier.percentage : 0;
      const accruedAmount = salesAmount * (pct / 100);
      const totalPaid = currentUserMember.payments ? currentUserMember.payments.reduce((acc, p) => acc + p.amount, 0) : 0;
      const nextTier = [...currentUserMember.commissionScale].sort((a,b) => a.fromAmount - b.fromAmount).find(t => t.fromAmount > salesAmount);
      return { pct, amount: accruedAmount, nextTier, totalPaid };
  };

  // --- RENDER ENERGY BAR (MONEY) ---
  const renderEnergyBar = (isSellerView: boolean, commData: any, mySales: number) => {
      const currentSales = isSellerView ? mySales : stats.totalSales; // Use mySales for seller view
      const target = monthlyTarget;
      const progress = target > 0 ? Math.min((currentSales / target) * 100, 100) : 0;
      
      return (
          <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden animate-fadeIn">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                  <TrendingUp size={100} />
              </div>
              <div className="flex flex-col md:flex-row justify-between items-end mb-4 relative z-10">
                  <div>
                      <h3 className="text-gray-400 font-bold text-xs uppercase tracking-widest mb-1">
                          {isSellerView ? 'Tu Objetivo Mensual (Ventas)' : 'Objetivo de Facturación Mensual'}
                      </h3>
                      <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black">${currentSales.toLocaleString()}</span>
                          <span className="text-gray-500 font-medium">/</span>
                          {isEditingTarget ? (
                              <div className="flex items-center gap-2">
                                  <input 
                                      type="number" 
                                      className="bg-slate-800 text-white border border-slate-700 rounded px-2 py-1 w-32 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                                      value={tempTarget}
                                      onChange={(e) => setTempTarget(e.target.value)}
                                      autoFocus
                                  />
                                  <button onClick={handleSaveTarget} className="bg-green-600 hover:bg-green-700 p-1 rounded"><Check size={16}/></button>
                                  <button onClick={() => setIsEditingTarget(false)} className="bg-red-600 hover:bg-red-700 p-1 rounded"><X size={16}/></button>
                              </div>
                          ) : (
                              <div className="flex items-center gap-2 group cursor-pointer" onClick={() => setIsEditingTarget(true)}>
                                  <span className="text-xl font-bold text-gray-500 border-b border-dashed border-gray-600 hover:text-gray-300 transition-colors">
                                      ${target.toLocaleString()}
                                  </span>
                                  <Edit2 size={12} className="opacity-0 group-hover:opacity-100 text-gray-500 transition-opacity"/>
                              </div>
                          )}
                      </div>
                  </div>
                  <div className="text-right">
                      <span className={`text-2xl font-black ${progress >= 100 ? 'text-green-400' : 'text-blue-400'}`}>
                          {progress.toFixed(1)}%
                      </span>
                      {commData && commData.nextTier && isSellerView && (
                          <p className="text-xs text-yellow-400 mt-1 font-bold animate-pulse">
                              ¡Faltan ${ (commData.nextTier.fromAmount - currentSales).toLocaleString() } para el {commData.nextTier.percentage}%!
                          </p>
                      )}
                  </div>
              </div>
              <div className="h-4 bg-slate-800 rounded-full overflow-hidden relative border border-slate-700">
                  <div 
                      className={`h-full transition-all duration-1000 ease-out ${progress >= 100 ? 'bg-gradient-to-r from-green-500 to-emerald-400' : 'bg-gradient-to-r from-blue-600 to-purple-500'}`}
                      style={{ width: `${progress}%` }}
                  >
                      <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(255,255,255,0.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.15)_50%,rgba(255,255,255,0.15)_75%,transparent_75%,transparent)] bg-[length:20px_20px]"></div>
                  </div>
              </div>
          </div>
      );
  };

  // --- RENDER UNIT BAR (ADMIN ONLY) ---
  const renderUnitBar = () => {
      const currentUnits = stats.totalBastidoresSold;
      const target = unitTarget;
      const progress = target > 0 ? Math.min((currentUnits / target) * 100, 100) : 0;

      return (
          <div className="bg-white rounded-2xl p-6 text-slate-900 border border-gray-200 shadow-sm relative overflow-hidden mt-4">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                  <Package size={80} />
              </div>
              <div className="flex flex-col md:flex-row justify-between items-end mb-4 relative z-10">
                  <div>
                      <h3 className="text-gray-400 font-bold text-xs uppercase tracking-widest mb-1">
                          Cantidad de Bastidores Vendidos (Unidades)
                      </h3>
                      <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black">{currentUnits}</span>
                          <span className="text-gray-400 font-medium">/</span>
                          {isEditingUnitTarget ? (
                              <div className="flex items-center gap-2">
                                  <input 
                                      type="number" 
                                      className="bg-gray-100 text-slate-900 border border-gray-300 rounded px-2 py-1 w-24 font-bold focus:ring-2 focus:ring-black outline-none"
                                      value={tempUnitTarget}
                                      onChange={(e) => setTempUnitTarget(e.target.value)}
                                      autoFocus
                                  />
                                  <button onClick={handleSaveUnitTarget} className="bg-green-600 text-white hover:bg-green-700 p-1 rounded"><Check size={16}/></button>
                                  <button onClick={() => setIsEditingUnitTarget(false)} className="bg-red-600 text-white hover:bg-red-700 p-1 rounded"><X size={16}/></button>
                              </div>
                          ) : (
                              <div className="flex items-center gap-2 group cursor-pointer" onClick={() => setIsEditingUnitTarget(true)}>
                                  <span className="text-xl font-bold text-gray-500 border-b border-dashed border-gray-300 hover:text-black transition-colors">
                                      {target} u.
                                  </span>
                                  <Edit2 size={12} className="opacity-0 group-hover:opacity-100 text-gray-400 transition-opacity"/>
                              </div>
                          )}
                      </div>
                  </div>
                  <div className="text-right">
                      <span className={`text-2xl font-black ${progress >= 100 ? 'text-green-600' : 'text-purple-600'}`}>
                          {progress.toFixed(1)}%
                      </span>
                  </div>
              </div>
              <div className="h-4 bg-gray-100 rounded-full overflow-hidden relative border border-gray-200">
                  <div 
                      className={`h-full transition-all duration-1000 ease-out ${progress >= 100 ? 'bg-gradient-to-r from-green-500 to-emerald-400' : 'bg-gradient-to-r from-indigo-500 to-purple-500'}`}
                      style={{ width: `${progress}%` }}
                  ></div>
              </div>
          </div>
      );
  };

  const renderDailyBoard = (isSellerView: boolean, sellerQuotes?: Quote[]) => {
      // Find stats for the selected date
      const year = dailyDashboardDate.getFullYear();
      const month = dailyDashboardDate.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
      
      const quotesToUse = isSellerView && sellerQuotes ? sellerQuotes : stats.allQuotes;

      const dailyStatsMap = new Map();
      quotesToUse.forEach(q => {
          const d = new Date(q.fecha);
          if (d.getFullYear() === year && d.getMonth() === month) {
              const day = d.getDate();
              const curr = dailyStatsMap.get(day) || { quotes: 0, sales: 0, clients: 0, won: 0, lost: 0, potential: 0 };
              curr.quotes += 1;
              if (q.estado === QuoteStatus.ACCEPTED) {
                  curr.sales += q.total;
                  curr.won += 1;
              } else if (q.estado === QuoteStatus.REJECTED) {
                  curr.lost += 1;
              } else {
                  curr.potential += 1;
              }
              dailyStatsMap.set(day, curr);
          }
      });

      const clients = db.getClients();
      // If seller view, filter clients too? Generally new clients are attributed.
      // But keeping simple for now, maybe just quotes logic is enough for board.
      clients.forEach(c => {
          if (c.createdAt) {
              // If seller view, check ownership
              if (isSellerView && c.sellerId !== currentUserMember?.email) return;

              const d = new Date(c.createdAt);
              if (d.getFullYear() === year && d.getMonth() === month) {
                  const day = d.getDate();
                  const curr = dailyStatsMap.get(day) || { quotes: 0, sales: 0, clients: 0, won: 0, lost: 0, potential: 0 };
                  curr.clients += 1;
                  dailyStatsMap.set(day, curr);
              }
          }
      });

      const changeMonth = (delta: number) => {
          const newDate = new Date(dailyDashboardDate);
          newDate.setMonth(newDate.getMonth() + delta);
          setDailyDashboardDate(newDate);
      };

      return (
          <div className="w-full bg-white p-6 rounded-3xl shadow-sm border border-gray-200 mt-2 mb-8">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-lg text-slate-900 flex items-center">
                      <Calendar size={20} className="mr-2 text-slate-500"/> Tablero Diario
                  </h3>
                  <div className="flex items-center gap-4 bg-gray-100 rounded-xl p-1">
                      <button onClick={() => changeMonth(-1)} className="p-2 hover:bg-white rounded-lg shadow-sm transition-all"><ChevronLeft size={16}/></button>
                      <span className="font-bold text-slate-800 w-32 text-center capitalize text-sm">
                          {dailyDashboardDate.toLocaleString('es-ES', { month: 'long', year: 'numeric' })}
                      </span>
                      <button onClick={() => changeMonth(1)} className="p-2 hover:bg-white rounded-lg shadow-sm transition-all"><ChevronRight size={16}/></button>
                  </div>
              </div>

              <div className="overflow-x-auto pb-4 custom-scrollbar">
                  <div className="flex space-x-4 min-w-max px-1">
                      {daysArray.map(day => {
                          const data = dailyStatsMap.get(day) || { quotes: 0, sales: 0, clients: 0, won: 0, lost: 0, potential: 0 };
                          const isToday = new Date().toDateString() === new Date(year, month, day).toDateString();
                          const hasActivity = data.quotes > 0 || data.sales > 0 || data.clients > 0;
                          
                          const totalOpp = data.won + data.lost + data.potential;
                          const winPct = totalOpp > 0 ? (data.won / totalOpp) * 100 : 0;
                          const potPct = totalOpp > 0 ? (data.potential / totalOpp) * 100 : 0;

                          return (
                              <div 
                                key={day} 
                                className={`flex flex-col w-36 rounded-2xl border p-4 transition-all hover:-translate-y-1 ${
                                    isToday ? 'bg-white border-blue-500 ring-2 ring-blue-100 shadow-lg' : 
                                    hasActivity ? 'bg-white border-gray-200 shadow-sm' : 'bg-gray-50 border-gray-100 opacity-60'
                                }`}
                              >
                                  <span className={`text-xs font-black uppercase mb-3 text-center block ${isToday ? 'text-blue-600' : 'text-gray-400'}`}>
                                      {new Date(year, month, day).toLocaleString('es-ES', { weekday: 'short' })} {day}
                                  </span>
                                  
                                  <div className="text-center mb-3">
                                      <p className={`text-lg font-black ${data.sales > 0 ? 'text-green-600' : 'text-gray-300'}`}>
                                          ${data.sales > 0 ? (data.sales >= 1000000 ? `${(data.sales/1000000).toFixed(1)}M` : `${(data.sales/1000).toFixed(0)}k`) : '-'}
                                      </p>
                                  </div>

                                  <div className="flex justify-between text-[10px] font-bold text-gray-500 mb-3 px-1">
                                      <div className="flex flex-col items-center">
                                          <span className="text-blue-600">{data.quotes}</span>
                                          <span>Cotiz.</span>
                                      </div>
                                      <div className="flex flex-col items-center">
                                          <span className="text-purple-600">{data.clients}</span>
                                          <span>Nuevos</span>
                                      </div>
                                  </div>

                                  <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden flex mt-auto">
                                      {data.won > 0 && <div style={{width: `${winPct}%`}} className="h-full bg-green-500"></div>}
                                      {data.potential > 0 && <div style={{width: `${potPct}%`}} className="h-full bg-yellow-400"></div>}
                                  </div>
                              </div>
                          );
                      })}
                  </div>
              </div>
          </div>
      );
  };

  // --- SELLER DASHBOARD COMPONENT ---
  const SellerDashboard = () => {
      // 1. FILTER QUOTES BY SELLER
      const myQuotes = stats.allQuotes.filter(q => q.sellerId === currentUserMember?.email);
      
      const pendingQuotes = myQuotes.filter(q => q.estado === QuoteStatus.PENDING);
      const sentQuotes = myQuotes.filter(q => q.estado === QuoteStatus.SENT);
      const acceptedQuotes = myQuotes.filter(q => q.estado === QuoteStatus.ACCEPTED);
      const rejectedQuotes = myQuotes.filter(q => q.estado === QuoteStatus.REJECTED);

      const pendingMoney = pendingQuotes.reduce((acc, q) => acc + q.total, 0);
      const sentMoney = sentQuotes.reduce((acc, q) => acc + q.total, 0);
      const acceptedMoney = acceptedQuotes.reduce((acc, q) => acc + q.total, 0);
      const rejectedMoney = rejectedQuotes.reduce((acc, q) => acc + q.total, 0);

      // List Data based on selection (Only show MY quotes)
      const filteredList = detailFilter 
        ? myQuotes.filter(q => q.estado === detailFilter).sort((a,b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
        : [];

      // Commission Data (Calculate on MY SALES only)
      const commData = calculateCommission(acceptedMoney);

      // --- CALCULATE SELLER SPECIFIC ACTIVITY FOR CHARTS ---
      const myDailyActivity = useMemo(() => {
          const activity = [];
          const todayObj = new Date();
          const myClients = db.getClients().filter(c => c.sellerId === currentUserMember?.email);
          for (let i = 29; i >= 0; i--) {
              const d = new Date();
              d.setDate(todayObj.getDate() - i);
              const dateStr = d.toISOString().split('T')[0];
              const displayDate = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
              const quotesCount = myQuotes.filter(q => q.fecha.startsWith(dateStr)).length;
              const newClientsCount = myClients.filter(c => c.createdAt && c.createdAt.startsWith(dateStr)).length;
              activity.push({ date: displayDate, quotesCount, newClientsCount });
          }
          return activity;
      }, [myQuotes]);

      const myHeatmap = useMemo(() => {
          const map: any = { 'Lunes':{morning:0,afternoon:0,evening:0}, 'Martes':{morning:0,afternoon:0,evening:0}, 'Miércoles':{morning:0,afternoon:0,evening:0}, 'Jueves':{morning:0,afternoon:0,evening:0}, 'Viernes':{morning:0,afternoon:0,evening:0}, 'Sábado':{morning:0,afternoon:0,evening:0}, 'Domingo':{morning:0,afternoon:0,evening:0} };
          const daysMap = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
          
          // Only use accepted quotes for heatmap to show "success" times
          const myAccepted = myQuotes.filter(q => q.estado === QuoteStatus.ACCEPTED);
          
          myAccepted.forEach(q => {
              const d = new Date(q.fecha);
              const dayName = daysMap[d.getDay()];
              const hour = d.getHours();
              if (map[dayName]) {
                  if (hour >= 8 && hour < 13) map[dayName].morning++;
                  else if (hour >= 13 && hour < 18) map[dayName].afternoon++;
                  else if (hour >= 18 && hour < 23) map[dayName].evening++;
              }
          });
          return Object.entries(map).map(([day, counts]: any) => ({ day, ...counts }));
      }, [myQuotes]);

      // --- CALCULATE SALES STREAK (SELLER SPECIFIC) ---
      const myStreak = useMemo(() => {
          const salesDates = [...new Set(myQuotes.filter(q => q.estado === QuoteStatus.ACCEPTED).map(q => q.fecha.split('T')[0]))].sort((a: string, b: string) => new Date(b).getTime() - new Date(a).getTime());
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
          return streak;
      }, [myQuotes]);


      // --- WALLET VIEW ---
      if (view === 'wallet') {
          return (
              <div className="space-y-6 animate-fadeIn pb-20">
                  <div className="flex items-center space-x-4 mb-6">
                    <button onClick={() => setView('overview')} className="p-2 hover:bg-gray-100 rounded-full">
                        <ArrowLeft size={24} className="text-gray-600"/>
                    </button>
                    <h2 className="text-3xl font-bold text-slate-900">Mi Billetera</h2>
                  </div>

                  <div className="bg-white p-8 rounded-3xl shadow-lg border border-gray-200">
                      <div className="flex flex-col md:flex-row gap-8 items-center">
                          <div className="flex-1 text-center md:text-left">
                              <p className="text-gray-500 font-bold uppercase tracking-widest text-xs mb-2">Comisión Acumulada</p>
                              <h3 className="text-5xl font-black text-slate-900">${commData.amount.toLocaleString()}</h3>
                              <p className="text-sm font-bold text-green-600 mt-2 bg-green-50 inline-block px-3 py-1 rounded-full">
                                  {commData.pct}% sobre ventas de ${acceptedMoney.toLocaleString()}
                              </p>
                          </div>
                          <div className="w-px h-24 bg-gray-200 hidden md:block"></div>
                          <div className="flex-1 text-center md:text-left">
                              <p className="text-gray-500 font-bold uppercase tracking-widest text-xs mb-2">Total Cobrado (Pagos)</p>
                              <h3 className="text-4xl font-black text-blue-600">${commData.totalPaid.toLocaleString()}</h3>
                          </div>
                          <div className="w-px h-24 bg-gray-200 hidden md:block"></div>
                          <div className="flex-1 text-center md:text-left">
                              <p className="text-gray-500 font-bold uppercase tracking-widest text-xs mb-2">Saldo Pendiente</p>
                              <h3 className="text-4xl font-black text-orange-500">${(commData.amount - commData.totalPaid).toLocaleString()}</h3>
                              <p className="text-xs text-gray-400 mt-2">Disponible para liquidar</p>
                          </div>
                      </div>
                  </div>

                  <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-200">
                      <h3 className="font-bold text-lg text-slate-900 mb-4 flex items-center">
                          <CheckCircle2 size={20} className="mr-2 text-green-500"/> Historial de Pagos Recibidos
                      </h3>
                      {currentUserMember?.payments && currentUserMember.payments.length > 0 ? (
                          <table className="w-full text-sm text-left">
                              <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-xs">
                                  <tr>
                                      <th className="p-4">Fecha</th>
                                      <th className="p-4">Nota / Concepto</th>
                                      <th className="p-4 text-right">Monto</th>
                                  </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                  {currentUserMember.payments.slice().reverse().map((p, idx) => (
                                      <tr key={idx}>
                                          <td className="p-4 font-medium">{new Date(p.date).toLocaleDateString()}</td>
                                          <td className="p-4 text-gray-600">{p.note}</td>
                                          <td className="p-4 text-right font-bold text-blue-600">${p.amount.toLocaleString()}</td>
                                      </tr>
                                  ))}
                              </tbody>
                          </table>
                      ) : (
                          <div className="p-8 text-center text-gray-400 font-medium bg-gray-50 rounded-xl">
                              Aún no has recibido pagos registrados.
                          </div>
                      )}
                  </div>
              </div>
          );
      }

      return (
          <div className="space-y-8 animate-fadeIn pb-20">
              {/* Header with Welcome */}
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                      <h2 className="text-3xl font-black text-slate-900 tracking-tight flex items-center">
                          Hola, {currentUserMember?.fullName.split(' ')[0] || 'Vendedor'} <span className="text-2xl ml-2">👋</span>
                      </h2>
                      <p className="text-gray-500 text-sm font-bold bg-blue-100 text-blue-800 px-2 py-1 rounded inline-block">Análisis de Tus Ventas (Dinero en Juego)</p>
                  </div>
                  <div className="flex gap-3">
                      <button 
                        onClick={() => setView('wallet')}
                        className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl shadow-lg border border-slate-900 font-bold flex items-center transition-all"
                      >
                          <Wallet size={18} className="mr-2 text-green-400"/> Mi Billetera
                      </button>
                  </div>
              </div>

              {/* RENDER MONEY BAR - Pass mySales instead of totalSales */}
              {renderEnergyBar(true, commData, acceptedMoney)}

              {/* NEW SELLER WIDGETS ROW (BALANCED) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* SALES STREAK (MY STREAK) */}
                  <div className="bg-gradient-to-br from-orange-500 to-red-500 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-3 opacity-20"><Flame size={60}/></div>
                      <h3 className="font-bold text-sm uppercase tracking-wide opacity-90">Racha de Ventas</h3>
                      <div className="flex items-baseline mt-2">
                          <span className="text-5xl font-black">{myStreak}</span>
                          <span className="ml-2 font-bold text-lg opacity-80">Días seguidos</span>
                      </div>
                      <p className="text-xs mt-2 font-medium bg-white/20 inline-block px-2 py-1 rounded">
                          {myStreak > 0 ? '¡Sigue así, el fuego está encendido!' : '¡Haz una venta hoy para encender la llama!'}
                      </p>
                  </div>

                  {/* TOP PRODUCT MONTH (CLICKABLE TO PRODUCTS VIEW) */}
                  <div 
                    onClick={() => setView('products')}
                    className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm relative cursor-pointer hover:shadow-md transition-all group"
                  >
                      <div className="absolute top-4 right-4 bg-yellow-100 text-yellow-700 p-2 rounded-full"><Award size={20}/></div>
                      <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wide group-hover:text-blue-600 transition-colors">Tendencia del Mes</h3>
                      <div className="mt-2">
                          <p className="text-2xl font-black text-slate-900">{stats.bestSeller || '-'}</p>
                          <p className="text-xs text-gray-400 mt-1">El producto más elegido por tus clientes.</p>
                      </div>
                  </div>
              </div>

              {/* KPI CARDS - DINERO EN JUEGO (Solo mis ventas) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* PENDING */}
                  <div 
                    onClick={() => setDetailFilter(QuoteStatus.PENDING)}
                    className={`relative p-6 rounded-3xl bg-white border border-yellow-400 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group overflow-hidden ${detailFilter === QuoteStatus.PENDING ? 'ring-2 ring-yellow-400' : ''}`}
                  >
                      <div className="flex items-center gap-2 mb-2">
                          <Clock size={20} className="text-yellow-600" />
                          <span className="text-xs font-black uppercase tracking-widest text-yellow-700">PENDIENTE (POTENCIAL)</span>
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 mb-1">${pendingMoney.toLocaleString()}</h3>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">DINERO EN ESPERA</p>
                  </div>

                  {/* SENT */}
                  <div 
                    onClick={() => setDetailFilter(QuoteStatus.SENT)}
                    className={`relative p-6 rounded-3xl bg-white border border-blue-400 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group overflow-hidden ${detailFilter === QuoteStatus.SENT ? 'ring-2 ring-blue-500' : ''}`}
                  >
                      <div className="flex items-center gap-2 mb-2">
                          <Send size={20} className="text-blue-600" />
                          <span className="text-xs font-black uppercase tracking-widest text-blue-700">ENVIADA (NEGOCIACIÓN)</span>
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 mb-1">${sentMoney.toLocaleString()}</h3>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">A LA ESPERA DE RESPUESTA</p>
                  </div>

                  {/* ACCEPTED */}
                  <div 
                    onClick={() => setDetailFilter(QuoteStatus.ACCEPTED)}
                    className={`relative p-6 rounded-3xl bg-white border border-green-500 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group overflow-hidden ${detailFilter === QuoteStatus.ACCEPTED ? 'ring-2 ring-emerald-500' : ''}`}
                  >
                      <div className="flex items-center gap-2 mb-2">
                          <CheckCircle2 size={24} className="text-green-600" />
                          <span className="text-xs font-black uppercase tracking-widest text-green-700">ACEPTADA (GANADA)</span>
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 mb-1">${acceptedMoney.toLocaleString()}</h3>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">VENTAS CONSOLIDADAS</p>
                  </div>

                  {/* REJECTED */}
                  <div 
                    onClick={() => setDetailFilter(QuoteStatus.REJECTED)}
                    className={`relative p-6 rounded-3xl bg-white border border-red-500 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group overflow-hidden ${detailFilter === QuoteStatus.REJECTED ? 'ring-2 ring-red-500' : ''}`}
                  >
                      <div className="flex items-center gap-2 mb-2">
                          <XCircle size={24} className="text-red-600" />
                          <span className="text-xs font-black uppercase tracking-widest text-red-700">RECHAZADA (PERDIDA)</span>
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 mb-1">${rejectedMoney.toLocaleString()}</h3>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">OPORTUNIDAD NO CERRADA</p>
                  </div>
              </div>

              {/* LIST DETAIL (CONDITIONAL) */}
              {detailFilter && (
                  <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden animate-slideDown">
                      <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
                          <h3 className="font-bold flex items-center gap-2">
                              <Filter size={16}/> Detalle: <span className="uppercase text-blue-300">{detailFilter}</span>
                          </h3>
                          <button onClick={() => setDetailFilter(null)} className="hover:text-gray-300"><XCircle size={20}/></button>
                      </div>
                      <div className="overflow-x-auto max-h-80 overflow-y-auto custom-scrollbar">
                          <table className="w-full text-sm text-left">
                              <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-xs sticky top-0 z-10">
                                  <tr>
                                      <th className="p-3">ID</th>
                                      <th className="p-3">Cliente</th>
                                      <th className="p-3">Fecha</th>
                                      <th className="p-3 text-right">Monto</th>
                                  </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                  {filteredList.map(q => (
                                      <tr key={q.id} className="hover:bg-blue-50/50">
                                          <td className="p-3 font-medium text-gray-900">#{q.id}</td>
                                          <td className="p-3 font-bold text-slate-700">{getClientName(q.clientId)}</td>
                                          <td className="p-3 text-gray-500">{new Date(q.fecha).toLocaleDateString()}</td>
                                          <td className="p-3 text-right font-bold">${q.total.toLocaleString()}</td>
                                      </tr>
                                  ))}
                                  {filteredList.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-gray-400">Sin datos.</td></tr>}
                              </tbody>
                          </table>
                      </div>
                  </div>
              )}

              {/* NEW COMBINED ACTIVITY SECTION (BOTTOM) */}
              <div className="border-t border-gray-200 pt-8 mt-4">
                  <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center">
                      <Calendar size={24} className="mr-2 text-slate-600"/> Actividad y Métricas Temporales
                  </h3>
                  
                  {renderDailyBoard(true, myQuotes)}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* DAILY TIMELINE CHART */}
                      <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                          <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center">
                              <TrendingUp size={20} className="mr-2 text-blue-600"/> Actividad Diaria (Últimos 30 días)
                          </h3>
                          <div className="h-64 w-full">
                              {myDailyActivity.length > 0 ? (
                                  <ResponsiveContainer width="99%" height="100%">
                                      <BarChart data={myDailyActivity} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9"/>
                                          <XAxis dataKey="date" tick={{fontSize: 10}} tickLine={false} axisLine={false} />
                                          <YAxis allowDecimals={false} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                                          <Tooltip 
                                            cursor={{fill: '#f8fafc'}}
                                            contentStyle={{backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'}}
                                          />
                                          <Legend wrapperStyle={{fontSize: '12px', paddingTop: '10px'}} />
                                          <Bar dataKey="quotesCount" name="Mis Cotizaciones" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={20} />
                                          <Bar dataKey="newClientsCount" name="Mis Clientes Nuevos" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                                      </BarChart>
                                  </ResponsiveContainer>
                              ) : (
                                  <EmptyChartState text="Sin actividad reciente" />
                              )}
                          </div>
                      </div>

                      {/* HEATMAP (Moved here) */}
                      <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                          <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center">
                              <Zap size={20} className="mr-2 text-purple-600"/> Mi Mapa de Calor (Ventas)
                          </h3>
                          <div className="overflow-x-auto">
                              <table className="w-full text-sm text-center">
                                  <thead>
                                      <tr className="text-gray-400 uppercase text-xs">
                                          <th className="p-2 text-left">Día</th>
                                          <th className="p-2">Mañana</th>
                                          <th className="p-2">Tarde</th>
                                          <th className="p-2">Noche</th>
                                      </tr>
                                  </thead>
                                  <tbody>
                                      {myHeatmap.map((day: any, i: number) => (
                                          <tr key={i} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                                              <td className="p-3 font-bold text-left text-slate-700">{day.day}</td>
                                              <td className="p-1">
                                                  <div style={{opacity: Math.max(0.1, Math.min(day.morning / 3 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                                      {day.morning > 0 ? day.morning : '-'}
                                                  </div>
                                              </td>
                                              <td className="p-1">
                                                  <div style={{opacity: Math.max(0.1, Math.min(day.afternoon / 3 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                                      {day.afternoon > 0 ? day.afternoon : '-'}
                                                  </div>
                                              </td>
                                              <td className="p-1">
                                                  <div style={{opacity: Math.max(0.1, Math.min(day.evening / 3 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                                      {day.evening > 0 ? day.evening : '-'}
                                                  </div>
                                              </td>
                                          </tr>
                                      ))}
                                  </tbody>
                              </table>
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      );
  };

  // ... (Rest of the file remains unchanged)
  // --- MAIN RENDER LOGIC ---

  // Check Role -> If Vendedor, show Seller Dashboard ONLY
  if (userRole === 'Vendedor') {
      return <SellerDashboard />;
  }

  // --- ADMIN / GERENCIA DASHBOARD (Below) ---

  if (view === 'sales') return <SalesView />;
  if (view === 'quotes_status') return <QuotesStatusView />;
  if (view === 'clients') return <ClientsView />;
  if (view === 'products') return <ProductsView />;
  
  // Data for overview chart
  const overviewProductData = [
    { name: 'Classic', value: stats.classicStandardCount, color: '#3b82f6' },
    { name: 'Profesional', value: stats.proStandardCount, color: '#8b5cf6' },
    { name: 'Box', value: stats.boxCount, color: '#f59e0b' },
    { name: 'Orbe', value: stats.orbeCount, color: '#ec4899' }
  ].filter(d => d.value > 0);

  // --- SUB-VIEWS COMPONENTS (Re-used for Admin) ---
  function SalesView() {
    // ... (unchanged)
    const [selectedMonth, setSelectedMonth] = useState<string>('all');

    // Filter quotes for the table based on selected month
    const filteredSales = useMemo(() => {
        if (selectedMonth === 'all') {
            return stats.allQuotes.filter(q => q.estado === QuoteStatus.ACCEPTED);
        }
        return stats.allQuotes.filter(q => {
            const date = new Date(q.fecha);
            const label = date.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
            return q.estado === QuoteStatus.ACCEPTED && label === selectedMonth;
        });
    }, [selectedMonth, stats.allQuotes]);

    const totalInView = filteredSales.reduce((acc, q) => acc + q.total, 0);

    return (
      <div className="space-y-6 animate-fadeIn">
        {/* ... (unchanged) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center space-x-4">
            <button onClick={() => setView('overview')} className="p-2 hover:bg-gray-100 rounded-full">
              <ArrowLeft size={24} className="text-gray-600"/>
            </button>
            <h2 className="text-2xl font-bold text-gray-800">Flujo de Ventas</h2>
          </div>
          
          <div className="flex items-center gap-3">
              {/* Export Button */}
              <button 
                onClick={handleExportSales}
                className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center hover:bg-green-700 transition-colors shadow-sm"
              >
                  <Download size={16} className="mr-2"/> Descargar Histórico Excel
              </button>

              {/* Month Selector */}
              <div className="flex items-center space-x-2 bg-white p-2 rounded-lg border border-gray-200 shadow-sm">
                 <Calendar size={18} className="text-gray-500 ml-2" />
                 <select 
                   className="p-1 text-gray-700 font-bold bg-transparent outline-none cursor-pointer"
                   value={selectedMonth}
                   onChange={(e) => setSelectedMonth(e.target.value)}
                 >
                   <option value="all">Ver Todo el Histórico</option>
                   {stats.monthlyStats.map((stat, idx) => (
                     <option key={idx} value={stat.month}>{stat.month}</option>
                   ))}
                 </select>
              </div>
          </div>
        </div>
        
        {/* KPI for Selected Period */}
        <div className="bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl p-6 text-white shadow-lg">
             <p className="text-sm opacity-90 font-medium">Facturación ({selectedMonth === 'all' ? 'Histórico' : selectedMonth})</p>
             <p className="text-3xl font-bold mt-1">${totalInView.toLocaleString()}</p>
             <p className="text-sm mt-2 opacity-80">{filteredSales.length} ventas registradas en este periodo.</p>
        </div>

        {/* Detailed List */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="font-bold text-lg mb-4 text-gray-700">Detalle de Ventas {selectedMonth !== 'all' && ` - ${selectedMonth}`}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-xs">
                <tr>
                  <th className="p-4">Fecha</th>
                  <th className="p-4">Cliente</th>
                  <th className="p-4 text-center">Items</th>
                  <th className="p-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-gray-50">
                    <td className="p-4 text-gray-500">{new Date(sale.fecha).toLocaleDateString()}</td>
                    <td className="p-4 font-bold text-gray-800">{getClientName(sale.clientId)}</td>
                    <td className="p-4 text-center">{sale.items.length}</td>
                    <td className="p-4 text-right font-bold text-green-600">${sale.total.toLocaleString()}</td>
                  </tr>
                ))}
                {filteredSales.length === 0 && (
                  <tr><td colSpan={4} className="p-6 text-center text-gray-400">No hay ventas en este periodo.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  function QuotesStatusView() {
    // ... (unchanged)
    const [statusFilter, setStatusFilter] = useState<QuoteStatus | 'All'>('All');

    const filteredQuotes = useMemo(() => {
        if (statusFilter === 'All') return stats.allQuotes;
        return stats.allQuotes.filter(q => q.estado === statusFilter);
    }, [statusFilter, stats.allQuotes]);

    return (
      <div className="space-y-6 animate-fadeIn">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
           <div className="flex items-center space-x-4">
            <button onClick={() => setView('overview')} className="p-2 hover:bg-gray-100 rounded-full">
                <ArrowLeft size={24} className="text-gray-600"/>
            </button>
            <h2 className="text-2xl font-bold text-gray-800">Estados de Cotización</h2>
           </div>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto space-x-1 bg-white p-1 rounded-xl shadow-sm border border-gray-200 mb-4">
             {['All', QuoteStatus.PENDING, QuoteStatus.SENT, QuoteStatus.ACCEPTED, QuoteStatus.REJECTED].map((status) => {
                 const isActive = statusFilter === status;
                 const label = status === 'All' ? 'Todas' : status;
                 return (
                     <button
                        key={status}
                        onClick={() => setStatusFilter(status as any)}
                        className={`flex-1 min-w-[100px] py-2 px-4 text-sm font-bold rounded-lg transition-all ${
                            isActive 
                            ? 'bg-slate-900 text-white shadow-md' 
                            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                        }`}
                     >
                         {label}
                     </button>
                 )
             })}
        </div>

        <div className="bg-white p-0 rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-700 font-bold uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="p-4">Fecha</th>
                <th className="p-4">ID</th>
                <th className="p-4">Cliente</th>
                <th className="p-4 text-right">Monto</th>
                <th className="p-4 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredQuotes.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4 text-gray-500">{new Date(q.fecha).toLocaleDateString()}</td>
                  <td className="p-4 text-gray-400">#{q.id}</td>
                  <td className="p-4 font-bold text-gray-800">{getClientName(q.clientId)}</td>
                  <td className="p-4 text-right font-medium">${q.total.toLocaleString()}</td>
                  <td className="p-4 text-center">
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                        q.estado === QuoteStatus.ACCEPTED ? 'bg-green-100 text-green-700' :
                        q.estado === QuoteStatus.PENDING ? 'bg-yellow-100 text-yellow-700' :
                        q.estado === QuoteStatus.REJECTED ? 'bg-red-100 text-red-700' :
                        'bg-blue-100 text-blue-700'
                    }`}>
                        {q.estado}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredQuotes.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-gray-400">No hay cotizaciones con este estado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  function ClientsView() {
    return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex items-center space-x-4 mb-6">
        <button onClick={() => setView('overview')} className="p-2 hover:bg-gray-100 rounded-full">
          <ArrowLeft size={24} className="text-gray-600"/>
        </button>
        <h2 className="text-2xl font-bold text-gray-800">Clientes por Localidad</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="font-bold text-lg mb-4 flex items-center"><MapPin size={20} className="mr-2 text-blue-500"/> Distribución Geográfica</h3>
          <div className="h-64 w-full">
            {stats.salesByLocation.length > 0 ? (
              <ResponsiveContainer width="99%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.salesByLocation as any[]}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                    nameKey="name"
                    label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {stats.salesByLocation.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChartState text="Carga clientes para ver su ubicación" />
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 h-96 overflow-y-auto">
          <h3 className="font-bold text-lg mb-4 text-gray-700">Ranking de Zonas</h3>
          <ul className="space-y-3">
             {stats.salesByLocation.map((loc, idx) => (
               <li key={idx} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                 <span className="font-medium text-gray-700">{loc.name}</span>
                 <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-bold">{loc.count} Clientes</span>
               </li>
             ))}
             {stats.salesByLocation.length === 0 && <p className="text-gray-400 text-center mt-10">Sin datos de ubicación aún.</p>}
          </ul>
        </div>
      </div>
    </div>
  );
  }

  function ProductsView() {
    const totalItems = stats.classicStandardCount + stats.proStandardCount + stats.boxCount + stats.orbeCount;
    const productData = [
      { name: 'Classic (Std)', value: stats.classicStandardCount, color: '#3b82f6' },
      { name: 'Profesional (Std)', value: stats.proStandardCount, color: '#8b5cf6' },
      { name: 'Box / Cajón', value: stats.boxCount, color: '#f59e0b' },
      { name: 'Orbe / Circular', value: stats.orbeCount, color: '#ec4899' }
    ].filter(item => item.value > 0);

    return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex items-center space-x-4 mb-6">
        <button onClick={() => setView('overview')} className="p-2 hover:bg-gray-100 rounded-full">
          <ArrowLeft size={24} className="text-gray-600"/>
        </button>
        <h2 className="text-2xl font-bold text-gray-800">Estadísticas de Productos</h2>
      </div>

      <div className="flex flex-col gap-6">
        {/* Full Width Top Chart */}
        <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="font-bold text-lg mb-4 text-gray-700 text-center">Comparativa de Modelos</h3>
          <div className="h-64 w-full">
            {totalItems > 0 ? (
              <ResponsiveContainer width="99%" height="100%">
                <BarChart 
                  layout="vertical"
                  data={productData}
                  margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                  <XAxis type="number" />
                  <YAxis type="category" dataKey="name" width={100} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {productData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
               <EmptyChartState text="Sin datos de productos" />
            )}
          </div>
        </div>

        {/* Bottom Scrollable List */}
        <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
           <h3 className="font-bold text-lg mb-4 flex items-center"><Ruler size={20} className="mr-2 text-purple-500"/> Detalle por Medidas (Scrollable)</h3>
           <div className="h-96 overflow-y-auto pr-4 border border-gray-100 rounded-lg p-2">
             <ul className="space-y-2">
               {stats.salesByDimension.map((dim, idx) => (
                 <li key={idx} className="flex items-center justify-between p-3 bg-gray-50 hover:bg-purple-50 transition-colors rounded-lg">
                   <div className="flex items-center">
                     <div className="w-10 h-10 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center font-bold text-lg mr-4">
                       {idx + 1}
                     </div>
                     <span className="font-bold text-gray-800 text-lg">{dim.label} cm</span>
                   </div>
                   <div className="flex items-center space-x-4">
                      <span className="text-sm font-bold text-purple-600 bg-purple-100 px-3 py-1 rounded-full">{dim.count} vendidos</span>
                   </div>
                 </li>
               ))}
               {stats.salesByDimension.length === 0 && (
                   <div className="h-full flex items-center justify-center p-10">
                       <p className="text-gray-400 text-sm">Sin datos de medidas para mostrar.</p>
                   </div>
               )}
             </ul>
           </div>
        </div>
      </div>
    </div>
  )};

  // ... (Standard Admin Dashboard Logic)
  return (
    <div className="space-y-6 relative">
      {/* Header Actions & Gamification */}
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-4">
         <div className="flex justify-between items-center w-full">
            <div>
                <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Dashboard</h2>
                <p className="text-gray-500 text-sm">Resumen general de tu negocio</p>
            </div>
            
            <div className="flex gap-2">
                <button 
                    onClick={handleExportSales}
                    className="flex items-center text-xs text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 px-3 py-2 rounded transition-colors font-bold"
                >
                    <Download size={14} className="mr-2" /> Reporte Excel (Ventas)
                </button>
                <button 
                    onClick={() => setShowDeleteModal(true)}
                    className="flex items-center text-xs text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-2 rounded transition-colors"
                >
                    <Trash2 size={14} className="mr-2" /> Eliminar Datos
                </button>
            </div>
         </div>
         
         {/* Render Energy Bar for Admin (Uses calculated comm data if logged as admin/seller) */}
         {renderEnergyBar(false, calculateCommission(stats.totalSales), stats.totalSales)}
         
         {/* Render Unit Bar ONLY FOR ADMIN */}
         {renderUnitBar()}
      </div>
      
      {/* NEW ADMIN WIDGETS ROW (Heatmap & CashFlow) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* CASH FLOW PROJECTION */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
              <h3 className="font-bold text-lg text-slate-900 mb-4 flex items-center">
                  <DollarSign size={20} className="mr-2 text-green-600"/> Proyección de Caja
              </h3>
              <div className="flex justify-between items-end mb-4">
                  <div>
                      <p className="text-xs text-gray-500 uppercase font-bold">Por Cobrar (Estimado)</p>
                      <p className="text-2xl font-black text-blue-600">${stats.cashFlowProjection.pendingCollection.toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                      <p className="text-xs text-gray-500 uppercase font-bold">Deuda Proveedores</p>
                      <p className="text-2xl font-black text-red-500">${stats.cashFlowProjection.supplierDebt.toLocaleString()}</p>
                  </div>
              </div>
              <div className="h-4 bg-gray-100 rounded-full overflow-hidden flex">
                  <div style={{width: '50%'}} className="h-full bg-blue-500"></div>
                  <div style={{width: '50%'}} className="h-full bg-red-400"></div>
              </div>
              <div className="flex justify-between text-[10px] font-bold text-gray-400 mt-1 uppercase">
                  <span>Ingresos Pendientes</span>
                  <span>Egresos Pendientes</span>
              </div>
          </div>

          {/* DEAD STOCK ALERT */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm flex flex-col">
              <h3 className="font-bold text-lg text-slate-900 mb-4 flex items-center">
                  <Archive size={20} className="mr-2 text-orange-500"/> Alerta de Stock Muerto
              </h3>
              {stats.deadStock.length > 0 ? (
                  <div className="flex-1 overflow-auto max-h-32 pr-2">
                      <p className="text-xs text-gray-500 mb-2">Items en inventario sin ventas en los últimos 90 días:</p>
                      <div className="flex flex-wrap gap-2">
                          {stats.deadStock.map((dim, i) => (
                              <span key={i} className="bg-orange-50 text-orange-700 px-2 py-1 rounded text-xs font-bold border border-orange-100">
                                  {dim} cm
                              </span>
                          ))}
                      </div>
                  </div>
              ) : (
                  <div className="flex-1 flex items-center justify-center text-gray-400 text-sm italic">
                      <CheckCircle2 size={16} className="mr-1 text-green-500"/> Inventario saludable.
                  </div>
              )}
          </div>
      </div>

      {/* NEW COMBINED ACTIVITY SECTION (BOTTOM) */}
      <div className="border-t border-gray-200 pt-8 mt-4">
          <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center">
              <Calendar size={24} className="mr-2 text-slate-600"/> Actividad y Métricas Temporales
          </h3>
          
          {renderDailyBoard(false)}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* DAILY TIMELINE CHART */}
              <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                  <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center">
                      <TrendingUp size={20} className="mr-2 text-blue-600"/> Actividad Diaria (Últimos 30 días)
                  </h3>
                  <div className="h-64 w-full">
                      {stats.dailyActivity.length > 0 ? (
                          <ResponsiveContainer width="99%" height="100%">
                              <BarChart data={stats.dailyActivity} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9"/>
                                  <XAxis dataKey="date" tick={{fontSize: 10}} tickLine={false} axisLine={false} />
                                  <YAxis allowDecimals={false} tick={{fontSize: 10}} axisLine={false} tickLine={false} />
                                  <Tooltip 
                                    cursor={{fill: '#f8fafc'}}
                                    contentStyle={{backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'}}
                                  />
                                  <Legend wrapperStyle={{fontSize: '12px', paddingTop: '10px'}} />
                                  <Bar dataKey="quotesCount" name="Cotizaciones" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={20} />
                                  <Bar dataKey="newClientsCount" name="Nuevos Clientes" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
                              </BarChart>
                          </ResponsiveContainer>
                      ) : (
                          <EmptyChartState text="Sin actividad reciente" />
                      )}
                  </div>
              </div>

              {/* HEATMAP (Moved here) */}
              <div className="w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                  <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center">
                      <Zap size={20} className="mr-2 text-purple-600"/> Mapa de Calor Semanal
                  </h3>
                  <div className="overflow-x-auto">
                      <table className="w-full text-sm text-center">
                          <thead>
                              <tr className="text-gray-400 uppercase text-xs">
                                  <th className="p-2 text-left">Día</th>
                                  <th className="p-2">Mañana</th>
                                  <th className="p-2">Tarde</th>
                                  <th className="p-2">Noche</th>
                              </tr>
                          </thead>
                          <tbody>
                              {stats.salesHeatmap.map((day, i) => (
                                  <tr key={i} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                                      <td className="p-3 font-bold text-left text-slate-700">{day.day}</td>
                                      <td className="p-1">
                                          <div style={{opacity: Math.max(0.1, Math.min(day.morning / 5 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                              {day.morning > 0 ? day.morning : '-'}
                                          </div>
                                      </td>
                                      <td className="p-1">
                                          <div style={{opacity: Math.max(0.1, Math.min(day.afternoon / 5 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                              {day.afternoon > 0 ? day.afternoon : '-'}
                                          </div>
                                      </td>
                                      <td className="p-1">
                                          <div style={{opacity: Math.max(0.1, Math.min(day.evening / 5 + 0.1, 1))}} className="bg-blue-500 text-white rounded py-1 text-xs font-bold shadow-sm">
                                              {day.evening > 0 ? day.evening : '-'}
                                          </div>
                                      </td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              </div>
          </div>
      </div>

      {/* CUSTOM DELETE MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-scaleIn">
             <div className="flex justify-center mb-4 text-red-500">
               <div className="bg-red-100 p-4 rounded-full">
                 <AlertTriangle size={40} />
               </div>
             </div>
             <h3 className="text-xl font-bold text-center text-gray-900 mb-2">¿Eliminar TODOS los datos?</h3>
             <p className="text-center text-gray-600 mb-6">
               Esta acción eliminará todos los clientes y cotizaciones. La aplicación quedará vacía.
               <br/><br/>
               <span className="font-bold">¿Estás seguro?</span>
             </p>
             <div className="flex gap-4">
               <button 
                 onClick={() => setShowDeleteModal(false)}
                 className="flex-1 py-3 px-4 rounded-xl border border-gray-300 text-gray-700 font-bold hover:bg-gray-50 transition-colors"
               >
                 Cancelar
               </button>
               <button 
                 onClick={() => db.clearAllData()}
                 className="flex-1 py-3 px-4 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 shadow-lg transition-colors flex justify-center items-center"
               >
                 <Trash2 size={18} className="mr-2" />
                 Sí, Limpiar Todo
               </button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;