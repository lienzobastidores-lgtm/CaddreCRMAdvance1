
import React, { useState, useMemo } from 'react';
import { db } from '../services/db';
import { QuoteStatus, Quote, BastidorType, BastidorShape } from '../types';
import { generateFinancialReport } from '../services/pdfGenerator';
import { calculateQuoteProfitability } from '../services/costs';
import { exportToCSV } from '../services/exportUtils';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area, LineChart, Line, ComposedChart, Legend, Cell
} from 'recharts';
import { 
  TrendingUp, TrendingDown, DollarSign, Calendar, Filter, 
  PieChart as PieIcon, ArrowUpRight, ArrowDownRight, Activity, Download, Clock, Percent, Wallet, CheckSquare, Square, Send, CheckCircle2, XCircle, X, Award, Lightbulb
} from 'lucide-react';

const AdvancedStats: React.FC = () => {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<string>('all'); 
  // Added 'balance' metric
  const [activeMetric, setActiveMetric] = useState<'revenue' | 'orders' | 'ticket' | 'record' | 'profit' | 'balance'>('revenue');
  
  // Opportunity Detail State
  const [opportunityDetail, setOpportunityDetail] = useState<QuoteStatus | null>(null);

  // Selection for PDF
  const [selectedPeriodLabels, setSelectedPeriodLabels] = useState<string[]>([]);

  const quotes = db.getQuotes();
  const acceptedQuotes = quotes.filter(q => q.estado === QuoteStatus.ACCEPTED);
  const allExpenses = db.getExpenses();
  const allSupplierTxs = db.getSupplierTransactions();
  const costRefs = db.getCostReferences(); // FIX: Load Refs

  const availableYears = useMemo(() => {
    const years = new Set(acceptedQuotes.map(q => new Date(q.fecha).getFullYear()));
    years.add(new Date().getFullYear()); 
    return Array.from(years).sort((a, b) => b - a);
  }, [acceptedQuotes]);

  const getClientName = (id: number) => {
      const c = db.getClientById(id);
      return c ? `${c.nombre} ${c.apellido}` : 'Cliente Eliminado';
  };

  const formatDateDisplay = (dateStr: string) => {
      if(!dateStr) return '-';
      return new Date(dateStr).toLocaleDateString();
  };

  // --- OPPORTUNITY METRICS CALCULATION (Filtered) ---
  const filteredTimeQuotes = useMemo(() => {
      const isMonthlyView = selectedMonth !== 'all';
      const mIdx = isMonthlyView ? parseInt(selectedMonth) : -1;

      return quotes.filter(q => {
          const d = new Date(q.fecha);
          const matchYear = d.getFullYear() === selectedYear;
          const matchMonth = isMonthlyView ? d.getMonth() === mIdx : true;
          return matchYear && matchMonth;
      });
  }, [quotes, selectedYear, selectedMonth]);

  const opportunityStats = useMemo(() => {
      const pending = filteredTimeQuotes.filter(q => q.estado === QuoteStatus.PENDING).reduce((acc, q) => acc + q.total, 0);
      const sent = filteredTimeQuotes.filter(q => q.estado === QuoteStatus.SENT).reduce((acc, q) => acc + q.total, 0);
      const accepted = filteredTimeQuotes.filter(q => q.estado === QuoteStatus.ACCEPTED).reduce((acc, q) => acc + q.total, 0);
      const rejected = filteredTimeQuotes.filter(q => q.estado === QuoteStatus.REJECTED).reduce((acc, q) => acc + q.total, 0);

      return { pending, sent, accepted, rejected };
  }, [filteredTimeQuotes]);

  // List for the detail view
  const detailedOpportunityList = useMemo(() => {
      if (!opportunityDetail) return [];
      return filteredTimeQuotes.filter(q => q.estado === opportunityDetail).sort((a,b) => b.total - a.total);
  }, [filteredTimeQuotes, opportunityDetail]);


  const statsData = useMemo(() => {
    const isMonthlyView = selectedMonth !== 'all';
    const monthIndex = isMonthlyView ? parseInt(selectedMonth) : -1;

    // Filter Data by Time
    const filteredQuotes = acceptedQuotes.filter(q => {
      const date = new Date(q.fecha);
      const matchYear = date.getFullYear() === selectedYear;
      const matchMonth = isMonthlyView ? date.getMonth() === monthIndex : true;
      return matchYear && matchMonth;
    });

    const filteredExpenses = allExpenses.filter(e => {
        if(!e.date) return false;
        const [y, m, d] = e.date.split('-'); 
        const year = Number(y);
        const month = Number(m) - 1; // 0-based index
        
        const matchYear = year === selectedYear;
        const matchMonth = isMonthlyView ? month === monthIndex : true;
        return matchYear && matchMonth;
    });

    const filteredSupplierPayments = allSupplierTxs.filter(t => {
        if(t.type !== 'payment') return false;
        if(!t.date) return false;
        const [y, m] = t.date.split('-');
        const year = Number(y);
        const month = Number(m) - 1;

        const matchYear = year === selectedYear;
        const matchMonth = isMonthlyView ? month === monthIndex : true;
        return matchYear && matchMonth;
    });

    // --- AGGREGATES & LINE PROFITABILITY ---
    let totalRevenue = 0;
    let totalOrders = 0;
    let totalProfit = 0;
    
    // Line Profitability Accumulators
    const lineStats: Record<string, { revenue: number, profit: number, count: number }> = {
        'Classic': { revenue: 0, profit: 0, count: 0 },
        'Profesional': { revenue: 0, profit: 0, count: 0 },
        'Box': { revenue: 0, profit: 0, count: 0 },
        'Orbe': { revenue: 0, profit: 0, count: 0 }
    };

    filteredQuotes.forEach(q => {
        totalRevenue += q.total;
        totalOrders += 1;
        
        // Calculate Quote Profit if missing
        let qProfit = q.netProfit;
        let qEstimatedCost = q.estimatedCost;
        if (qProfit === undefined) {
             const calc = calculateQuoteProfitability(q.items, q.descuentoGlobal, q.costoEnvio, q.freeShipping || false, costRefs);
             qProfit = calc.netProfit;
             qEstimatedCost = calc.totalCost;
        }
        totalProfit += qProfit;

        // Distribute profit by line (approximate by item revenue share)
        const totalItemsRevenue = q.items.reduce((acc, i) => acc + i.subtotal, 0);
        
        if (totalItemsRevenue > 0) {
            q.items.forEach(item => {
                let lineKey = 'Classic';
                if (item.forma === BastidorShape.BOX) lineKey = 'Box';
                else if (item.forma === BastidorShape.CIRCULAR) lineKey = 'Orbe';
                else if (item.tipo === BastidorType.PROFESSIONAL) lineKey = 'Profesional';

                const itemShare = item.subtotal / totalItemsRevenue;
                // Proportional profit for this item
                const itemProfit = qProfit! * itemShare; 
                
                if (lineStats[lineKey]) {
                    lineStats[lineKey].revenue += item.subtotal; // Revenue before discount/shipping logic
                    lineStats[lineKey].profit += itemProfit;
                    lineStats[lineKey].count += item.cantidad;
                }
            });
        }
    });

    const totalOpExpenses = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalSupplierPayments = filteredSupplierPayments.reduce((sum, t) => sum + t.amount, 0);
    const totalOutflow = totalOpExpenses + totalSupplierPayments;
    const netBalance = totalRevenue - totalOutflow;
    
    const averageTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const averageMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    // Format Line Stats for Chart
    const lineProfitData = Object.entries(lineStats)
        .map(([name, data]) => ({
            name,
            profit: data.profit,
            revenue: data.revenue,
            margin: data.revenue > 0 ? (data.profit / data.revenue) * 100 : 0
        }))
        .sort((a,b) => b.profit - a.profit); 

    // Recommendations Logic
    const recommendations = [];
    if (lineProfitData.length > 0) {
        const bestLine = lineProfitData[0];
        const worstLine = lineProfitData[lineProfitData.length - 1];
        
        if (bestLine.profit > 0) recommendations.push(`La línea ${bestLine.name} genera la mayor ganancia neta. ¡Prioriza su venta!`);
        if (worstLine.margin < 20 && worstLine.revenue > 0) recommendations.push(`Atención: ${worstLine.name} tiene un margen bajo (${worstLine.margin.toFixed(1)}%). Revisa costos.`);
        if (lineProfitData.find(l => l.name === 'Box')?.profit === 0) recommendations.push("La línea Box no tiene movimiento. ¿Lanzar una promo?");
    }

    // --- BREAKDOWN ---
    let breakdown: any[] = [];
    let bestEntity: any = { name: '', revenue: 0, fullName: '' };

    if (isMonthlyView) {
        // DAILY
        const daysInMonth = new Date(selectedYear, monthIndex + 1, 0).getDate();
        const dailyData = Array(daysInMonth).fill(0).map((_, i) => ({
            index: i + 1,
            label: `${i + 1}`, 
            fullName: `${i + 1} de ${new Date(selectedYear, monthIndex).toLocaleString('es-ES', { month: 'long' })}`,
            revenue: 0,
            orders: 0,
            profit: 0,
            expenses: 0
        }));

        filteredQuotes.forEach(q => {
            const day = new Date(q.fecha).getDate();
            if (dailyData[day - 1]) {
                dailyData[day - 1].revenue += q.total;
                dailyData[day - 1].orders += 1;
                // Profit
                let qProfit = q.netProfit;
                if (qProfit === undefined) {
                     const calc = calculateQuoteProfitability(q.items, q.descuentoGlobal, q.costoEnvio, q.freeShipping || false, costRefs);
                     qProfit = calc.netProfit;
                }
                dailyData[day - 1].profit += qProfit;
            }
        });

        // Add Expenses to Daily Data
        filteredExpenses.forEach(e => {
            const day = Number(e.date.split('-')[2]); // Robust
            if (dailyData[day - 1]) dailyData[day - 1].expenses += e.amount;
        });
        filteredSupplierPayments.forEach(t => {
            const day = Number(t.date.split('-')[2]);
            if (dailyData[day - 1]) dailyData[day - 1].expenses += t.amount;
        });


        breakdown = dailyData.map((curr, idx) => {
             const prev = dailyData[idx - 1];
             const growth = prev && prev.revenue > 0 ? ((curr.revenue - prev.revenue) / prev.revenue) * 100 : 0;
             const margin = curr.revenue > 0 ? (curr.profit / curr.revenue) * 100 : 0;
             return {
                 ...curr,
                 growth,
                 margin,
                 averageTicket: curr.orders > 0 ? curr.revenue / curr.orders : 0,
                 netBalance: curr.revenue - curr.expenses
             };
        });
        bestEntity = breakdown.reduce((a, b) => a.revenue > b.revenue ? a : b, breakdown[0]);
        if(bestEntity.revenue > 0) bestEntity.name = `Día ${bestEntity.label}`;

    } else {
        // MONTHLY
        const monthsData = Array(12).fill(0).map((_, i) => ({
            index: i,
            label: new Date(2000, i, 1).toLocaleString('es-ES', { month: 'short' }),
            fullName: new Date(2000, i, 1).toLocaleString('es-ES', { month: 'long' }),
            revenue: 0,
            orders: 0,
            profit: 0,
            expenses: 0
        }));

        filteredQuotes.forEach(q => {
             const m = new Date(q.fecha).getMonth();
             monthsData[m].revenue += q.total;
             monthsData[m].orders += 1;
             let qProfit = q.netProfit;
             if (qProfit === undefined) {
                  const calc = calculateQuoteProfitability(q.items, q.descuentoGlobal, q.costoEnvio, q.freeShipping || false, costRefs);
                  qProfit = calc.netProfit;
             }
             monthsData[m].profit += qProfit;
        });

        filteredExpenses.forEach(e => {
            const m = Number(e.date.split('-')[1]) - 1; // 0-based
            monthsData[m].expenses += e.amount;
        });
        filteredSupplierPayments.forEach(t => {
            const m = Number(t.date.split('-')[1]) - 1;
            monthsData[m].expenses += t.amount;
        });


        breakdown = monthsData.map((curr, idx) => {
            const prev = monthsData[idx - 1];
            const growth = prev && prev.revenue > 0 ? ((curr.revenue - prev.revenue) / prev.revenue) * 100 : 0;
            const margin = curr.revenue > 0 ? (curr.profit / curr.revenue) * 100 : 0;
            return {
                ...curr,
                growth,
                margin,
                averageTicket: curr.orders > 0 ? curr.revenue / curr.orders : 0,
                netBalance: curr.revenue - curr.expenses
            };
        });

        bestEntity = breakdown.reduce((a, b) => a.revenue > b.revenue ? a : b, breakdown[0]);
        if(bestEntity.revenue > 0) bestEntity.name = bestEntity.fullName;
    }

    const topPerformers = [...breakdown]
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)
        .map(item => ({ 
            name: isMonthlyView ? `Día ${item.label}` : item.fullName, 
            value: item.revenue 
        }));

    return {
      totalRevenue,
      totalOrders,
      averageTicket,
      totalProfit,
      averageMargin,
      totalOutflow,
      netBalance,
      breakdown, 
      bestEntity,
      topPerformers,
      isMonthlyView,
      lineProfitData,
      recommendations
    };

  }, [selectedYear, selectedMonth, acceptedQuotes, allExpenses, allSupplierTxs, costRefs]);

  // Helper functions
  const formatCurrency = (val: number) => `$${val.toLocaleString()}`;

  const toggleSelection = (label: string) => {
      setSelectedPeriodLabels(prev =>
          prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label]
      );
  };

  const toggleAll = () => {
      if (selectedPeriodLabels.length === statsData.breakdown.length && statsData.breakdown.length > 0) {
          setSelectedPeriodLabels([]);
      } else {
          setSelectedPeriodLabels(statsData.breakdown.map(item => item.label));
      }
  };

  const handleDownloadReportCSV = () => {
      const dataToExport = selectedPeriodLabels.length > 0
          ? statsData.breakdown.filter(item => selectedPeriodLabels.includes(item.label))
          : statsData.breakdown;

      if (dataToExport.length === 0) return alert("No hay datos para exportar");

      const csvData = dataToExport.map(item => ({
          Periodo: statsData.isMonthlyView ? `Día ${item.label}` : item.fullName,
          Ingresos: item.revenue,
          Pedidos: item.orders,
          TicketPromedio: item.averageTicket,
          Ganancia: item.profit,
          Margen: item.margin.toFixed(2) + '%',
          Gastos: item.expenses,
          Balance: item.netBalance
      }));

      exportToCSV(csvData, `Reporte_Financiero_${selectedYear}_${selectedMonth}`, [
          { header: 'Periodo', key: 'Periodo' },
          { header: 'Ingresos ($)', key: 'Ingresos' },
          { header: 'Pedidos', key: 'Pedidos' },
          { header: 'Ticket Promedio ($)', key: 'TicketPromedio' },
          { header: 'Ganancia Neta ($)', key: 'Ganancia' },
          { header: 'Margen (%)', key: 'Margen' },
          { header: 'Gastos ($)', key: 'Gastos' },
          { header: 'Balance ($)', key: 'Balance' }
      ]);
  };

  const handleDownloadReportPDF = () => {
      const dataToExport = selectedPeriodLabels.length > 0
          ? statsData.breakdown.filter(item => selectedPeriodLabels.includes(item.label))
          : statsData.breakdown;

      if (dataToExport.length === 0) return alert("No hay datos para exportar");

      let finalTotals = {
          totalRevenue: statsData.totalRevenue,
          totalOrders: statsData.totalOrders,
          averageTicket: statsData.averageTicket,
          bestMonth: statsData.bestEntity
      };

      // Recalculate totals if filtering
      if (selectedPeriodLabels.length > 0 && selectedPeriodLabels.length < statsData.breakdown.length) {
           const rev = dataToExport.reduce((a,b) => a + b.revenue, 0);
           const ord = dataToExport.reduce((a,b) => a + b.orders, 0);
           const tkt = ord > 0 ? rev / ord : 0;
           const best = dataToExport.reduce((a,b) => a.revenue > b.revenue ? a : b, dataToExport[0] || { revenue: 0, name: '-' });
           
           finalTotals = {
               totalRevenue: rev,
               totalOrders: ord,
               averageTicket: tkt,
               bestMonth: { ...best, name: statsData.isMonthlyView ? `Día ${best.label}` : best.fullName }
           };
      }

      generateFinancialReport(selectedYear, {
          ...finalTotals,
          monthlyBreakdown: dataToExport.map(item => ({
              label: statsData.isMonthlyView ? `Día ${item.label}` : item.label,
              revenue: item.revenue,
              orders: item.orders,
              averageTicket: item.averageTicket,
              growth: item.growth
          }))
      });
  };
  
  return (
    <div className="space-y-8 animate-fadeIn pb-20">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-gray-200 pb-6">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Análisis Financiero</h2>
          <p className="text-gray-500 mt-1">
             {statsData.isMonthlyView 
               ? `Detalle diario de ${new Date(selectedYear, parseInt(selectedMonth)).toLocaleString('es-ES', { month: 'long' })} ${selectedYear}`
               : `Reporte anual consolidado ${selectedYear}`
             }
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 bg-white p-1.5 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center px-3 text-gray-500 font-medium text-sm">
                    <Calendar size={16} className="mr-2" />
                    <span className="hidden sm:inline">Año:</span>
                </div>
                <select 
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="bg-gray-100 text-slate-900 font-bold text-sm py-2 px-4 rounded-lg outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer border-transparent"
                >
                    {availableYears.map(year => (
                    <option key={year} value={year}>{year}</option>
                    ))}
                </select>
            </div>
            <div className="flex items-center gap-3 bg-white p-1.5 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center px-3 text-gray-500 font-medium text-sm">
                    <Clock size={16} className="mr-2" />
                    <span className="hidden sm:inline">Mes:</span>
                </div>
                <select 
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-gray-100 text-slate-900 font-bold text-sm py-2 px-4 rounded-lg outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer border-transparent capitalize"
                >
                    <option value="all">Todo el Año</option>
                    {Array.from({length: 12}).map((_, i) => (
                        <option key={i} value={i.toString()}>
                            {new Date(2000, i, 1).toLocaleString('es-ES', { month: 'long' })}
                        </option>
                    ))}
                </select>
            </div>
            <div className="flex gap-2">
                <button 
                    onClick={handleDownloadReportCSV}
                    className="bg-green-50 text-green-700 border border-green-200 px-4 py-2 rounded-xl text-sm font-bold flex items-center hover:bg-green-100 transition-colors shadow-sm"
                    title="Descargar Excel"
                >
                    <Download size={16} className="mr-2"/> Excel
                </button>
                <button 
                    onClick={handleDownloadReportPDF}
                    className="bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center hover:bg-slate-800 transition-colors shadow-md"
                    title="Descargar PDF"
                >
                    <Download size={16} className="mr-2"/> PDF
                </button>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
        {/* Metric Cards... */}
        <div 
            onClick={() => setActiveMetric('revenue')}
            className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'revenue' ? 'bg-slate-900 text-white ring-4 ring-slate-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-slate-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><DollarSign size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'revenue' ? 'text-slate-400' : 'text-gray-500'}`}>Ingresos</p>
          <h3 className="text-xl font-bold">{formatCurrency(statsData.totalRevenue)}</h3>
        </div>

        <div 
            onClick={() => setActiveMetric('balance')}
            className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'balance' ? 'bg-teal-600 text-white ring-4 ring-teal-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-teal-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><Wallet size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'balance' ? 'text-teal-200' : 'text-gray-500'}`}>Balance Neto</p>
          <h3 className={`text-xl font-bold ${activeMetric === 'balance' ? 'text-white' : statsData.netBalance >= 0 ? 'text-teal-600' : 'text-red-600'}`}>
              {formatCurrency(statsData.netBalance)}
          </h3>
          <p className={`text-[10px] mt-1 font-bold ${activeMetric === 'balance' ? 'text-teal-100' : 'text-gray-400'}`}>
              Gastos: -${(statsData.totalOutflow/1000).toFixed(0)}k
          </p>
        </div>

        <div 
             onClick={() => setActiveMetric('profit')}
             className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'profit' ? 'bg-emerald-600 text-white ring-4 ring-emerald-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-emerald-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><Percent size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'profit' ? 'text-emerald-200' : 'text-gray-500'}`}>Rentabilidad (Est)</p>
          <h3 className="text-xl font-bold">{formatCurrency(statsData.totalProfit)}</h3>
          <p className={`text-[10px] mt-1 font-bold ${activeMetric === 'profit' ? 'text-emerald-100' : 'text-emerald-600'}`}>
              Margen: {statsData.averageMargin.toFixed(0)}%
          </p>
        </div>

        <div 
             onClick={() => setActiveMetric('ticket')}
             className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'ticket' ? 'bg-blue-600 text-white ring-4 ring-blue-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-blue-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><Activity size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'ticket' ? 'text-blue-200' : 'text-gray-500'}`}>Ticket Prom</p>
          <h3 className="text-xl font-bold">{formatCurrency(statsData.averageTicket)}</h3>
        </div>

        <div 
             onClick={() => setActiveMetric('orders')}
             className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'orders' ? 'bg-purple-600 text-white ring-4 ring-purple-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-purple-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><Filter size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'orders' ? 'text-purple-200' : 'text-gray-500'}`}>Pedidos</p>
          <h3 className="text-xl font-bold">{statsData.totalOrders}</h3>
        </div>

         <div 
             onClick={() => setActiveMetric('record')}
             className={`cursor-pointer p-4 rounded-2xl shadow-lg relative overflow-hidden group transition-all transform hover:scale-[1.02] ${
                activeMetric === 'record' ? 'bg-orange-500 text-white ring-4 ring-orange-200' : 'bg-white text-slate-900 border border-gray-200 hover:border-orange-300'
            }`}
        >
          <div className="absolute top-0 right-0 p-4 opacity-10"><TrendingUp size={60} /></div>
          <p className={`text-xs font-bold mb-1 ${activeMetric === 'record' ? 'text-orange-100' : 'text-gray-500'}`}>{statsData.isMonthlyView ? 'Día Récord' : 'Mes Récord'}</p>
          <h3 className="text-lg font-bold capitalize truncate">{statsData.bestEntity.revenue > 0 ? statsData.bestEntity.name : '-'}</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-slate-900">
                {activeMetric === 'revenue' && 'Evolución de Ingresos'}
                {activeMetric === 'balance' && 'Balance Neto (Ingresos - Gastos)'}
                {activeMetric === 'profit' && 'Análisis de Rentabilidad vs Ingresos'}
                {activeMetric === 'ticket' && 'Evolución Ticket Promedio'}
                {activeMetric === 'orders' && 'Volumen de Pedidos'}
                {activeMetric === 'record' && `Top 5 ${statsData.isMonthlyView ? 'Días' : 'Meses'}`}
            </h3>
            <span className="text-xs font-bold bg-gray-100 px-2 py-1 rounded text-gray-500">
                {statsData.isMonthlyView ? 'Desglose Diario' : 'Desglose Mensual'}
            </span>
          </div>

          <div className="h-80 w-full mb-6">
            <ResponsiveContainer width="99%" height="100%">
              {activeMetric === 'revenue' && (
                <AreaChart data={statsData.breakdown} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} tickFormatter={(val) => `$${val/1000}k`} />
                  <Tooltip formatter={(value: number) => [formatCurrency(value), 'Ingresos']} />
                  <Area type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
                </AreaChart>
              )}
              {/* Other charts logic remains same... */}
              {activeMetric === 'balance' && (
                <BarChart data={statsData.breakdown} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                    <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                    <Tooltip 
                        formatter={(value: number, name: string) => [formatCurrency(value), name === 'revenue' ? 'Ingresos' : name === 'expenses' ? 'Egresos' : 'Balance']}
                        labelStyle={{color: '#0f172a'}}
                    />
                    <Legend />
                    <Bar dataKey="revenue" name="Ingresos" fill="#cbd5e1" radius={[4, 4, 0, 0]} stackId="a" />
                    <Bar dataKey="expenses" name="Gastos (Op + Prov)" fill="#ef4444" radius={[4, 4, 0, 0]} stackId="b" />
                </BarChart>
              )}
              {activeMetric === 'profit' && (
                <ComposedChart data={statsData.breakdown} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                  <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} tickFormatter={(val) => `$${val/1000}k`} />
                  <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{fill: '#10b981', fontSize: 12}} />
                  <Tooltip />
                  <Legend />
                  <Bar yAxisId="left" dataKey="revenue" name="Ingresos" fill="#cbd5e1" radius={[4, 4, 0, 0]} barSize={20} />
                  <Line yAxisId="left" type="monotone" dataKey="profit" name="Ganancia Neta" stroke="#10b981" strokeWidth={3} dot={{r:3}} />
                  <Line yAxisId="right" type="monotone" dataKey="margin" name="Margen %" stroke="#f59e0b" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                </ComposedChart>
              )}
              {activeMetric === 'orders' && (
                <BarChart data={statsData.breakdown} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                   <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                   <Tooltip formatter={(value: number) => [value, 'Pedidos']} />
                   <Bar dataKey="orders" fill="#9333ea" radius={[4, 4, 0, 0]} barSize={statsData.isMonthlyView ? 15 : 40} />
                </BarChart>
              )}
              {activeMetric === 'ticket' && (
                <LineChart data={statsData.breakdown} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                   <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                   <Tooltip formatter={(value: number) => [formatCurrency(value), 'Ticket Promedio']} />
                   <Line type="monotone" dataKey="averageTicket" stroke="#2563eb" strokeWidth={3} dot={{r:4}} />
                </LineChart>
              )}
              {activeMetric === 'record' && (
                  <BarChart layout="vertical" data={statsData.topPerformers} margin={{ top: 10, right: 30, left: 40, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" width={90} tick={{fontSize: 12, fontWeight: 'bold'}} />
                    <Tooltip formatter={(value: number) => [formatCurrency(value), 'Facturación']} />
                    <Bar dataKey="value" fill="#f97316" radius={[0, 4, 4, 0]} barSize={30} />
                  </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* --- OPPORTUNITY CARDS BELOW CHART --- */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-gray-100">
                <div 
                    onClick={() => setOpportunityDetail(QuoteStatus.PENDING)}
                    className={`relative p-4 rounded-xl bg-white border cursor-pointer hover:shadow-lg transition-all ${opportunityDetail === QuoteStatus.PENDING ? 'ring-2 ring-yellow-400 border-yellow-400' : 'border-yellow-400 shadow-sm'}`}
                >
                    <div className="flex items-center gap-2 mb-2">
                        <Clock size={16} className="text-yellow-600" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-yellow-700">PENDIENTE</span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 mb-1">${opportunityStats.pending.toLocaleString()}</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">DINERO EN ESPERA</p>
                </div>

                <div 
                    onClick={() => setOpportunityDetail(QuoteStatus.SENT)}
                    className={`relative p-4 rounded-xl bg-white border cursor-pointer hover:shadow-lg transition-all ${opportunityDetail === QuoteStatus.SENT ? 'ring-2 ring-blue-400 border-blue-400' : 'border-blue-400 shadow-sm'}`}
                >
                    <div className="flex items-center gap-2 mb-2">
                        <Send size={16} className="text-blue-600" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-blue-700">ENVIADA</span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 mb-1">${opportunityStats.sent.toLocaleString()}</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">NEGOCIACIÓN</p>
                </div>

                <div 
                    onClick={() => setOpportunityDetail(QuoteStatus.ACCEPTED)}
                    className={`relative p-4 rounded-xl bg-white border cursor-pointer hover:shadow-lg transition-all ${opportunityDetail === QuoteStatus.ACCEPTED ? 'ring-2 ring-green-500 border-green-500' : 'border-green-500 shadow-sm'}`}
                >
                    <div className="flex items-center gap-2 mb-2">
                        <CheckCircle2 size={16} className="text-green-600" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-green-700">GANADA</span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 mb-1">${opportunityStats.accepted.toLocaleString()}</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">CONSOLIDADO</p>
                </div>

                <div 
                    onClick={() => setOpportunityDetail(QuoteStatus.REJECTED)}
                    className={`relative p-4 rounded-xl bg-white border cursor-pointer hover:shadow-lg transition-all ${opportunityDetail === QuoteStatus.REJECTED ? 'ring-2 ring-red-500 border-red-500' : 'border-red-500 shadow-sm'}`}
                >
                    <div className="flex items-center gap-2 mb-2">
                        <XCircle size={16} className="text-red-600" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-red-700">PERDIDA</span>
                    </div>
                    <h3 className="text-xl font-black text-slate-900 mb-1">${opportunityStats.rejected.toLocaleString()}</h3>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">NO CERRADO</p>
                </div>
          </div>

          {/* DETAILED LIST FOR OPPORTUNITIES */}
          {opportunityDetail && (
              <div className="mt-4 bg-gray-50 rounded-xl border border-gray-200 overflow-hidden animate-slideDown">
                  <div className="p-3 bg-slate-900 text-white flex justify-between items-center">
                      <span className="text-xs font-bold uppercase">Detalle: {opportunityDetail} ({detailedOpportunityList.length})</span>
                      <button onClick={() => setOpportunityDetail(null)} className="hover:text-gray-300"><X size={16}/></button>
                  </div>
                  <div className="max-h-60 overflow-y-auto custom-scrollbar">
                      <table className="w-full text-xs text-left">
                          <thead className="text-gray-500 font-bold uppercase border-b border-gray-200 bg-white">
                              <tr>
                                  <th className="p-3">ID</th>
                                  <th className="p-3">Cliente</th>
                                  <th className="p-3">Fecha</th>
                                  <th className="p-3 text-right">Monto</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                              {detailedOpportunityList.map(q => (
                                  <tr key={q.id} className="hover:bg-white transition-colors">
                                      <td className="p-3 font-medium">#{q.id}</td>
                                      <td className="p-3 font-bold text-slate-700">{getClientName(q.clientId)}</td>
                                      <td className="p-3 text-gray-500">{formatDateDisplay(q.fecha)}</td>
                                      <td className="p-3 text-right font-bold">${q.total.toLocaleString()}</td>
                                  </tr>
                              ))}
                              {detailedOpportunityList.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-gray-400">Sin datos.</td></tr>}
                          </tbody>
                      </table>
                  </div>
              </div>
          )}
        </div>

        {/* (Summary box same as original) */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-6">Resumen del Periodo</h3>
              <div className="space-y-6">
                  <div className={`flex items-center justify-between p-4 rounded-xl transition-all ${activeMetric === 'profit' ? 'bg-emerald-50 border border-emerald-100' : 'bg-gray-50'}`}>
                      <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-full ${activeMetric === 'profit' ? 'bg-emerald-200 text-emerald-800' : 'bg-gray-200 text-gray-500'}`}>
                              <Percent size={20} />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-gray-700">Margen Neto</p>
                            <p className="text-xs text-gray-400">Promedio</p>
                          </div>
                      </div>
                      <span className="font-bold text-emerald-600">{statsData.averageMargin.toFixed(1)}%</span>
                  </div>

                  <div className={`flex items-center justify-between p-4 rounded-xl transition-all ${activeMetric === 'balance' ? 'bg-teal-50 border border-teal-100' : 'bg-gray-50'}`}>
                      <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-full ${activeMetric === 'balance' ? 'bg-teal-200 text-teal-800' : 'bg-gray-200 text-gray-500'}`}>
                              <Wallet size={20} />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-gray-700">Total Egresos</p>
                            <p className="text-xs text-gray-400">Op + Prov</p>
                          </div>
                      </div>
                      <span className="font-bold text-red-600">-${(statsData.totalOutflow/1000).toFixed(0)}k</span>
                  </div>
              </div>
            </div>

            {/* --- RECOMMENDATIONS --- */}
            <div className="mt-6 bg-blue-50 border border-blue-100 p-4 rounded-xl">
                <h4 className="text-xs font-bold text-blue-800 uppercase flex items-center mb-2">
                    <Lightbulb size={12} className="mr-1"/> Recomendaciones
                </h4>
                <ul className="space-y-1">
                    {statsData.recommendations.map((rec, idx) => (
                        <li key={idx} className="text-[10px] text-blue-700 font-medium leading-tight">• {rec}</li>
                    ))}
                    {statsData.recommendations.length === 0 && <li className="text-[10px] text-blue-700">Sin datos suficientes.</li>}
                </ul>
            </div>
        </div>
      </div>

      {/* --- NEW SECTION: COMPARATIVA DE RENTABILIDAD POR LÍNEA --- */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center">
              <Award size={20} className="mr-2 text-purple-600"/> Ranking de Rentabilidad por Línea
          </h3>
          <div className="h-64 w-full mb-6">
              {statsData.lineProfitData.length > 0 ? (
                  <ResponsiveContainer width="99%" height="100%">
                      <BarChart data={statsData.lineProfitData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                          <XAxis type="number" hide />
                          <YAxis type="category" dataKey="name" width={80} tick={{fontWeight: 'bold', fontSize: 12}} />
                          <Tooltip 
                              cursor={{fill: 'transparent'}}
                              content={({ active, payload }) => {
                                  if (active && payload && payload.length) {
                                      const data = payload[0].payload;
                                      return (
                                          <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg">
                                              <p className="font-bold text-slate-900">{data.name}</p>
                                              <p className="text-sm text-green-600 font-bold">Ganancia: ${data.profit.toLocaleString()}</p>
                                              <p className="text-xs text-gray-500">Facturación: ${data.revenue.toLocaleString()}</p>
                                              <p className="text-xs text-blue-600 font-bold mt-1">Margen: {data.margin.toFixed(1)}%</p>
                                          </div>
                                      );
                                  }
                                  return null;
                              }}
                          />
                          <Bar dataKey="profit" radius={[0, 4, 4, 0]} barSize={30}>
                              {statsData.lineProfitData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={index === 0 ? '#10b981' : '#3b82f6'} />
                              ))}
                          </Bar>
                      </BarChart>
                  </ResponsiveContainer>
              ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 border border-dashed rounded-lg bg-gray-50">
                      Sin datos de rentabilidad calculada.
                  </div>
              )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {statsData.lineProfitData.map((line, idx) => (
                  <div key={idx} className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                      <p className="text-xs font-bold text-gray-500 uppercase mb-1">{idx + 1}. {line.name}</p>
                      <p className="text-lg font-black text-slate-900">${line.profit.toLocaleString()}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${line.margin > 30 ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          Margen {line.margin.toFixed(0)}%
                      </span>
                  </div>
              ))}
          </div>
      </div>

      {/* --- SECTION: SELECTION TABLE FOR PDF --- */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
              <h3 className="font-bold text-gray-800 uppercase text-sm">Detalle para Reporte</h3>
              <span className="text-xs text-gray-500">Selecciona los items a incluir en la descarga</span>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                  <thead className="bg-gray-100 text-gray-700 font-bold uppercase text-xs">
                      <tr>
                          <th className="p-3 text-center w-10">
                              <button onClick={toggleAll} className="text-gray-500 hover:text-blue-600">
                                  {selectedPeriodLabels.length === statsData.breakdown.length && statsData.breakdown.length > 0 ? <CheckSquare size={16}/> : <Square size={16}/>}
                              </button>
                          </th>
                          <th className="p-3">Periodo ({statsData.isMonthlyView ? 'Día' : 'Mes'})</th>
                          <th className="p-3 text-right">Ingresos</th>
                          <th className="p-3 text-right">Pedidos</th>
                          <th className="p-3 text-right">Rentabilidad</th>
                          <th className="p-3 text-right">Margen</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                      {statsData.breakdown.map((row, idx) => {
                          const isSelected = selectedPeriodLabels.includes(row.label);
                          return (
                              <tr key={idx} className={`hover:bg-blue-50 transition-colors ${isSelected ? 'bg-blue-50' : 'bg-white'}`}>
                                  <td className="p-3 text-center">
                                      <button onClick={() => toggleSelection(row.label)} className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-300'}`}>
                                          {isSelected ? <CheckSquare size={16}/> : <Square size={16}/>}
                                      </button>
                                  </td>
                                  <td className="p-3 font-medium text-gray-900">{statsData.isMonthlyView ? `Día ${row.label}` : row.fullName}</td>
                                  <td className="p-3 text-right font-bold text-slate-700">${row.revenue.toLocaleString()}</td>
                                  <td className="p-3 text-right">{row.orders}</td>
                                  <td className="p-3 text-right text-green-600 font-medium">${row.profit.toLocaleString()}</td>
                                  <td className="p-3 text-right text-xs">
                                      <span className={`px-2 py-1 rounded-full ${
                                          row.margin >= 30 ? 'bg-green-100 text-green-700' : row.margin >= 20 ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-red-700'
                                      }`}>
                                          {row.margin.toFixed(1)}%
                                      </span>
                                  </td>
                              </tr>
                          );
                      })}
                      {statsData.breakdown.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-gray-400">Sin datos para este periodo.</td></tr>}
                  </tbody>
              </table>
          </div>
      </div>
    </div>
  );
};

export default AdvancedStats;
