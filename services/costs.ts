
import { BastidorType, BastidorShape, QuoteItem, CostReference } from '../types';

/**
 * LÓGICA DE COSTOS (MODELO REVENTA / TERCERIZACIÓN)
 * 
 * ACTUALIZACIÓN: Lógica Estricta.
 * Se eliminó la importación de 'db' para evitar Dependencias Circulares.
 * Ahora se deben pasar las referencias de costo como argumento.
 */

const mapItemToLinea = (item: QuoteItem): string => {
    if (item.forma === BastidorShape.BOX) return 'Box';
    if (item.forma === BastidorShape.CIRCULAR) return 'Orbe';
    if (item.tipo === BastidorType.PROFESSIONAL) return 'Profesional';
    return 'Classic';
};

// Now accepts costRefs array
export const calculateItemCost = (item: QuoteItem, costRefs: CostReference[]): number => {
    // Normalizamos búsqueda para asegurar coincidencia exacta
    const specificRef = costRefs.find(r => 
        Number(r.width) === Number(item.ancho) && 
        Number(r.height) === Number(item.alto) && 
        r.linea === mapItemToLinea(item)
    );

    let unitCost = 0;

    if (specificRef) {
        unitCost = specificRef.costoProveedor + (specificRef.costoExtra || 0);
    } else {
        return 0;
    }

    return unitCost * item.cantidad;
};

export const calculateQuoteProfitability = (
    items: QuoteItem[], 
    discountPercent: number, 
    shippingCost: number, 
    freeShipping: boolean,
    costRefs: CostReference[] // Required argument
) => {
    let totalCostoProveedorYExtras = 0;

    for (const item of items) {
        const cost = calculateItemCost(item, costRefs);
        totalCostoProveedorYExtras += cost;
    }

    // Calcular Precio Venta Real (Revenue)
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const discountAmount = subtotal * (discountPercent / 100);
    const precioVenta = subtotal - discountAmount;

    // CONDICIÓN ESTRICTA:
    // Si no hay items, O el costo total es 0 (porque no hay referencias cargadas),
    // devolvemos 0 en todo para no mostrar datos falsos.
    if (items.length === 0 || totalCostoProveedorYExtras === 0) {
        return {
            revenue: precioVenta,
            totalCost: 0,
            netProfit: 0,
            profitMargin: 0,
            isValid: false 
        };
    }

    // Si hay envío gratis, es un costo extra para nosotros
    const costoEnvioAbsorbido = freeShipping ? shippingCost : 0;
    
    const costoTotalFinal = totalCostoProveedorYExtras + costoEnvioAbsorbido;
    const netProfit = precioVenta - costoTotalFinal;

    // Rentabilidad % (Margen sobre Venta)
    const profitMargin = precioVenta > 0 ? (netProfit / precioVenta) * 100 : 0;

    return {
        revenue: precioVenta,
        totalCost: costoTotalFinal,
        netProfit,
        profitMargin,
        isValid: true
    };
};

export const getMarginColor = (margin: number): string => {
    if (margin < 20) return 'text-white bg-red-600 border border-red-800 shadow-md shadow-red-200'; 
    if (margin < 25) return 'text-white bg-orange-500 border border-orange-600 shadow-md shadow-orange-200'; 
    return 'text-white bg-green-600 border border-green-700 shadow-md shadow-green-200'; 
};

export const getMarginLabel = (margin: number): string => {
    if (margin < 20) return 'CRÍTICO: REVISAR PEDIDO';
    if (margin < 25) return 'ALERTA: RENTABILIDAD BAJA';
    return 'RENTABILIDAD SALUDABLE';
};
