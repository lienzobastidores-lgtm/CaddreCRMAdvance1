
import { Quote, Client, BastidorType, BastidorShape, Supplier, SupplierTransaction, Expense, InvoiceCrossCheck } from '../types';
import { db } from './db'; // We need access to parameters for logic display

const getShortProductDescription = (type: BastidorType, shape: BastidorShape): string => {
  if (shape === BastidorShape.BOX) return 'Bastidor Cajón (Línea BOX)';
  if (shape === BastidorShape.CIRCULAR) return 'Bastidor Circular (Línea ORBE)';
  if (type === BastidorType.PROFESSIONAL) return 'Bastidor Línea Profesional';
  return 'Bastidor Línea Classic';
};

export const generateQuotePDF = (quote: Quote, client: Client): void => {
  if (!window.jspdf) {
    alert('Error: La librería PDF no se ha cargado correctamente.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const sysParams = db.getParameters();
  
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 15;
  const contentWidth = pageWidth - (marginX * 2);
  
  const colorBeige = [238, 232, 220]; 
  const colorBlack = [20, 20, 20];
  const colorDarkGray = [60, 60, 60];
  const colorWhite = [255, 255, 255]; 
  const colorRed = [180, 0, 0];
  const colorGreen = [0, 150, 0];
  const colorBlue = [37, 99, 235]; // Royal Blue
  const colorBorder = [200, 200, 200];

  const gap = 10; 
  const colWidth = (contentWidth - gap) / 2; 

  doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
  doc.rect(0, 0, pageWidth, pageHeight, 'F'); 

  const drawRoundedBox = (x: number, y: number, w: number, h: number, filled: boolean = false, fillColor: number[] = colorWhite) => {
      doc.setDrawColor(colorBorder[0], colorBorder[1], colorBorder[2]);
      doc.setLineWidth(0.1);
      if (filled) {
        doc.setFillColor(fillColor[0], fillColor[1], fillColor[2]);
        doc.roundedRect(x, y, w, h, 2, 2, 'FD');
      } else {
        doc.roundedRect(x, y, w, h, 2, 2, 'S');
      }
  };

  const drawHeaderStrip = (x: number, y: number, w: number, text: string) => {
      doc.setFillColor(20, 20, 20);
      doc.roundedRect(x, y, w, 7, 2, 2, 'F');
      doc.rect(x, y + 5, w, 2, 'F'); 
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9); 
      doc.setFont("helvetica", "bold");
      doc.text(text.toUpperCase(), x + 4, y + 4.5);
  };

  const centerText = (text: string, x: number, y: number, w: number, align: 'center'|'left'|'right' = 'center') => {
      doc.text(text, x + (align === 'center' ? w / 2 : 0), y, { align: align });
  };

  const headerY = 14;
  const headerHeight = 34; 

  const logoBoxX = marginX;
  drawRoundedBox(logoBoxX, headerY, colWidth, headerHeight, true, colorWhite);

  const logoTextX = logoBoxX + 6;
  const logoTextY = headerY + 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18); 
  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.text('CADDRE', logoTextX, logoTextY);
  
  const caddreW = doc.getTextWidth('CADDRE');
  doc.setFont("helvetica", "normal"); 
  doc.setTextColor(100, 100, 100);
  doc.text('BASTIDORES', logoTextX + caddreW + 3, logoTextY); 
  
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(colorDarkGray[0], colorDarkGray[1], colorDarkGray[2]);
  doc.text('CALIDAD PROFESIONAL PARA ARTISTAS', logoTextX, logoTextY + 5);

  const iconSize = 4;
  const igY = logoTextY + 10;
  
  doc.setDrawColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.setLineWidth(0.3);
  doc.roundedRect(logoTextX, igY - 3, iconSize, iconSize, 1, 1, 'S');
  doc.circle(logoTextX + (iconSize/2), igY - 1, 1, 'S');
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.text('@caddrebastidores', logoTextX + iconSize + 2, igY);

  const quoteBoxX = marginX + colWidth + gap;
  drawRoundedBox(quoteBoxX, headerY, colWidth, headerHeight, true, colorWhite);
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  centerText('PRESUPUESTO', quoteBoxX, logoTextY, colWidth, 'center');

  doc.setFontSize(11);
  doc.setTextColor(colorDarkGray[0], colorDarkGray[1], colorDarkGray[2]);
  centerText(`N° #${quote.id}`, quoteBoxX, logoTextY + 6, colWidth, 'center');
  
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  const formattedDate = new Date(quote.fecha).toLocaleDateString();
  centerText(`Fecha: ${formattedDate}`, quoteBoxX, logoTextY + 11, colWidth, 'center');

  const infoY = headerY + headerHeight + gap;
  const infoHeight = 42; 

  drawRoundedBox(logoBoxX, infoY, colWidth, infoHeight, true, colorWhite);
  drawHeaderStrip(logoBoxX, infoY, colWidth, 'DATOS DEL CLIENTE');

  const cx = logoBoxX + 5;
  const cy = infoY + 13;
  
  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  
  const clientName = client.id === 0 ? 'CONSUMIDOR FINAL' : `${client.nombre} ${client.apellido}`;
  doc.text(clientName.toUpperCase(), cx, cy);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10); 
  doc.setTextColor(colorDarkGray[0], colorDarkGray[1], colorDarkGray[2]);
  
  let lineY = cy + 5;
  const lineHeight = 5;
  
  if(client.dni) { doc.text(`DNI: ${client.dni}`, cx, lineY); lineY += lineHeight; }
  if(client.telefono) { doc.text(`Tel: ${client.telefono}`, cx, lineY); lineY += lineHeight; }
  
  if (client.localidad) {
      doc.text(client.localidad, cx, lineY);
      lineY += lineHeight;
  }
  if (client.direccion) {
      const addrLines = doc.splitTextToSize(client.direccion, colWidth - 10);
      doc.text(addrLines, cx, lineY);
  }

  const emisorX = quoteBoxX;
  drawRoundedBox(emisorX, infoY, colWidth, infoHeight, true, colorWhite);
  drawHeaderStrip(emisorX, infoY, colWidth, 'EMISOR');

  const ex = emisorX + 5;
  const ey = infoY + 13;

  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text('CADDRE BASTIDORES', ex, ey);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(colorDarkGray[0], colorDarkGray[1], colorDarkGray[2]);
  
  doc.text('Villa Carlos Paz, Córdoba, Argentina', ex, ey + 5);
  doc.text('Tel: 3541-385350', ex, ey + 5 + lineHeight);

  const tableY = infoY + infoHeight + 6;
  const tableRows: any[] = [];

  // Calculate List Subtotal for display logic
  let subtotalList = 0;

  quote.items.forEach(item => {
    const description = getShortProductDescription(item.tipo, item.forma);
    
    let medidas = `${item.ancho}x${item.alto} cm`;
    if (item.forma === BastidorShape.CIRCULAR) {
        medidas = `Ø ${item.ancho} cm`;
    }

    const itemData = [
      item.cantidad,
      medidas,
      description,
      `$${item.precioUnitario.toLocaleString()}`,
      `$${item.subtotal.toLocaleString()}`
    ];
    tableRows.push(itemData);
    subtotalList += item.subtotal;
  });

  (doc as any).autoTable({
    startY: tableY,
    head: [["CANT", "MEDIDAS", "DESCRIPCIÓN", "UNITARIO (LISTA)", "TOTAL"]],
    body: tableRows,
    theme: 'grid', 
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    headStyles: { 
      fillColor: colorBlack, 
      textColor: colorWhite, 
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 9, 
      cellPadding: 4
    },
    bodyStyles: { 
      textColor: colorBlack,
      cellPadding: 4,
      fontSize: 10,
      valign: 'middle',
      fillColor: colorWhite,
      lineWidth: 0.1,
      lineColor: [220, 220, 220]
    },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' }, // Increased to 24 to fit CANT comfortably
      1: { cellWidth: 30, fontStyle: 'bold', halign: 'center' }, 
      2: { cellWidth: 'auto' }, 
      3: { cellWidth: 35, halign: 'right' }, 
      4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' }  
    },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 4;
  
  const totalsBoxWidth = 100;
  const totalsBoxX = marginX + contentWidth - totalsBoxWidth;
  
  let currentY = finalY;

  // REVISED TOTALS BOX LOGIC (CASCADE)
  // 1. Subtotal List
  // 2. Bonus (Green Box) if applicable
  // 3. Extra Discount / Shipping
  // 4. Total Final

  const drawRow = (label: string, value: string, bgColor: number[], textColor: number[], isBold: boolean = false) => {
      doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
      doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 8, 1, 1, 'F');
      
      doc.setFont("helvetica", isBold ? "bold" : "normal");
      doc.setFontSize(10);
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text(label, totalsBoxX + 4, currentY + 5.5);
      
      doc.setFont("helvetica", "bold");
      doc.text(value, totalsBoxX + totalsBoxWidth - 4, currentY + 5.5, { align: 'right' });
      
      currentY += 10;
  };

  // 1. Subtotal List
  drawRow('Subtotal (Precio Lista)', `$${subtotalList.toLocaleString()}`, colorWhite, colorDarkGray);

  // 2. Bonus Box (Cascade) - STRICT CHECK: Only if paymentMode is selected
  let bonusAmount = 0;
  let bonusPercent = 0;
  let bonusLabel = '';
  
  // FIX: Explicitly check for 'cash' or 'installments'. If null/undefined, do nothing.
  const isCash = quote.paymentMode === 'cash';
  const isInstallments = quote.paymentMode === 'installments';

  if (isCash) {
      // CASH LOGIC
      bonusPercent = sysParams.strategy.bonificacionBase;
      bonusLabel = `BONIFICACIÓN PAGO EFECTIVO (${bonusPercent}%)`;
      bonusAmount = subtotalList * (bonusPercent / 100);
      // Draw Green Box
      drawRow(bonusLabel, `-$${bonusAmount.toLocaleString()}`, [220, 252, 231], [21, 128, 61], true);
  } else if (isInstallments) {
      // INSTALLMENT LOGIC (If active promo)
      bonusPercent = sysParams.strategy.bonificacionPromoCuotas;
      bonusLabel = `BONIFICACIÓN PROMO CUOTAS (${bonusPercent}%)`;
      bonusAmount = subtotalList * (bonusPercent / 100);
      // Draw Blue Box (Lighter blue for discount line)
      drawRow(bonusLabel, `-$${bonusAmount.toLocaleString()}`, [239, 246, 255], [37, 99, 235], true);
  }

  // 3. Extra Discount (Manual)
  if (quote.descuentoGlobal > 0) {
      const subtotalAfterBonus = subtotalList - bonusAmount;
      const extraDiscAmount = subtotalAfterBonus * (quote.descuentoGlobal / 100);
      drawRow(`Descuento Extra (${quote.descuentoGlobal}%)`, `-$${extraDiscAmount.toLocaleString()}`, colorWhite, colorRed);
  }

  // 4. Shipping / Pickup Point Logic
  let shippingLabel = 'Envío';
  let shippingValue = '';
  let isPickup = false;

  if (quote.deliveryLocation && (quote.deliveryLocation.includes('Carlos Paz') || quote.deliveryLocation.includes('Devoto'))) {
      shippingLabel = `Punto de Retiro: ${quote.deliveryLocation}`;
      shippingValue = 'SIN CARGO';
      isPickup = true;
  } else if (quote.freeShipping) {
      shippingValue = 'GRATIS';
  } else if (quote.costoEnvio > 0) {
      shippingValue = `$${quote.costoEnvio.toLocaleString()}`;
  }

  if (shippingValue) {
       drawRow(shippingLabel, shippingValue, colorWhite, isPickup || quote.freeShipping ? colorGreen : colorBlack, isPickup || quote.freeShipping);
  }

  // 5. Final Total
  currentY += 2; // Spacing
  doc.setFillColor(20, 20, 20);
  doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 12, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text('TOTAL FINAL', totalsBoxX + 4, currentY + 8);
  doc.setFontSize(14);
  doc.text(`$${quote.total.toLocaleString()}`, totalsBoxX + totalsBoxWidth - 4, currentY + 8, { align: 'right' });
  currentY += 16;

  // 6. INSTALLMENT PLAN BOX (Only if Installments selected)
  if (isInstallments && quote.installments) {
      const quotaValue = quote.total / quote.installments;
      
      doc.setDrawColor(37, 99, 235); // Blue Border
      doc.setLineWidth(0.5);
      doc.setFillColor(239, 246, 255); // Light Blue Fill
      doc.roundedRect(totalsBoxX, currentY, totalsBoxWidth, 20, 2, 2, 'FD');
      
      doc.setTextColor(30, 58, 138); // Dark Blue Text
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text(`PLAN ${quote.installments} CUOTAS SIN INTERÉS`, totalsBoxX + (totalsBoxWidth/2), currentY + 5, { align: 'center' });
      
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(`(BONIFICACIÓN ${bonusPercent}%)`, totalsBoxX + (totalsBoxWidth/2), currentY + 9, { align: 'center' });

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(`${quote.installments} cuotas de`, totalsBoxX + 10, currentY + 16);
      doc.text(`$${quotaValue.toLocaleString('es-AR', {maximumFractionDigits: 0})}`, totalsBoxX + totalsBoxWidth - 10, currentY + 16, { align: 'right' });
      
      currentY += 24;
  }

  // --- TECHNICAL SPECS & FOOTER ---
  // Moved further down as requested to avoid overlapping when many items
  let techY = Math.max(currentY + 20, finalY + 40); 

  if (techY > 240) {
    doc.addPage();
    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
    techY = 20;
  }

  doc.setFontSize(10); // Smaller font for header
  doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
  doc.setFont("helvetica", "bold");
  doc.text('DETALLE TÉCNICO BASTIDOR', marginX, techY);
  techY += 5;

  const hasClassic = quote.items.some(i => i.tipo === BastidorType.CLASSIC);
  const hasStandardPro = quote.items.some(i => i.tipo === BastidorType.PROFESSIONAL && i.forma === BastidorShape.STANDARD);
  const hasBox = quote.items.some(i => i.forma === BastidorShape.BOX);
  const hasOrbe = quote.items.some(i => i.forma === BastidorShape.CIRCULAR);

  const drawSpecBox = (title: string, text: string) => {
      const boxWidth = contentWidth;
      const textPadding = 6;
      const textAreaWidth = boxWidth - (textPadding * 2);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9); // Reduced font size for content
      
      const splitText = doc.splitTextToSize(text, textAreaWidth);
      const lines = splitText.length;
      const lineHeight = 4.5; // Compact line height
      
      const titleHeight = 8;
      const bottomPad = 4;
      
      const boxHeight = titleHeight + (lines * lineHeight) + bottomPad;

      if (techY + boxHeight > 285) { 
          doc.addPage(); 
          doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
          doc.rect(0, 0, pageWidth, pageHeight, 'F');
          techY = 20; 
      }
      
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(200, 200, 200);
      doc.roundedRect(marginX, techY, boxWidth, boxHeight, 2, 2, 'FD');
      
      doc.setDrawColor(20, 20, 20);
      doc.setLineWidth(1);
      doc.line(marginX, techY + 4, marginX, techY + boxHeight - 4); 
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
      doc.text(title.toUpperCase(), marginX + textPadding, techY + 6);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(colorDarkGray[0], colorDarkGray[1], colorDarkGray[2]);
      doc.text(splitText, marginX + textPadding, techY + 11);
      
      techY += boxHeight + 3; // Reduced spacing between boxes
  };

  if (hasClassic) drawSpecBox("LÍNEA CLASSIC", "Lienzo de 360g, 3 capas de imprimación, grano fino. Moldura 25x45mm. Ideal iniciantes.");
  if (hasStandardPro) drawSpecBox("LÍNEA PROFESIONAL", "Lienzo de 480g alta densidad, 4 capas de imprimación. Estructura reforzada moldura 25x45mm. Soporta técnicas complejas.");
  if (hasBox) drawSpecBox("BASTIDOR CAJÓN (LÍNEA BOX)", "Perfil profundo de 4.8x4.8 cm, moldura cuadrada. Lienzo de 480g alta densidad (Línea Profesional), 4 capas de imprimación. Ideal sin marco.");
  if (hasOrbe) drawSpecBox("BASTIDOR CIRCULAR (LÍNEA ORBE)", "Bastidor circular rígido MDF 18mm. Lienzo de 480g alta densidad (Línea Profesional), 4 capas de imprimación. Tensión perfecta.");

  techY += 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8); 
  doc.setTextColor(60, 60, 60);
  
  const disclaimerText = "IMPORTANTE: CADDRE no se hace responsable por daños ocasionados por el transporte. Los bastidores salen de fábrica rigurosamente controlados y perfectamente embalados.";
  
  const disclaimerWidth = contentWidth - 10;
  const splitDisclaimer = doc.splitTextToSize(disclaimerText, disclaimerWidth);
  const disclaimerHeight = (splitDisclaimer.length * 4) + 8;

  if (techY + disclaimerHeight + 75 > 285) { 
      doc.addPage(); 
      doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
      doc.rect(0, 0, pageWidth, pageHeight, 'F');
      techY = 20; 
  }

  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.1);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(marginX, techY, contentWidth, disclaimerHeight, 2, 2, 'FD');

  doc.text(splitDisclaimer, marginX + 5, techY + 5.5);

  techY += disclaimerHeight + 4;

  const termsHeight = 75; 
  
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.1);
  doc.roundedRect(marginX, techY, contentWidth, termsHeight, 2, 2, 'FD');

  let termY = techY + 8;
  const termX = marginX + 6;

  const addTermLine = (text: string, isBold: boolean = false, color: number[] = colorBlack) => {
      doc.setFont("helvetica", isBold ? "bold" : "normal");
      doc.setFontSize(10); 
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(text, termX, termY);
      termY += 6; 
  };

  addTermLine("(Tenemos aprox 15 días hábiles de producción, una vez fabricado se despacha)", true);
  addTermLine("El pedido se envía a cola de producción, únicamente abonado la totalidad del mismo.", true, colorRed);

  termY += 2; 
  addTermLine("Nota: Este presupuesto tiene una validez de 48 horas.", true);
  addTermLine("Contacto: CADDRE Bastidores tiene un solo número de contacto 3541-385350", false);
  addTermLine("Retiro 1: Punto de retiro por Villa Carlos Paz, Córdoba", false);
  addTermLine("Retiro 2: Punto de retiro sin cargo por Villa Devoto, Capital Federal.", false);
  addTermLine("Envíos: Hacemos envíos a todo el país (excluido Tierra del Fuego)", false);
  
  termY += 2;
  // Dynamic Payment Term Line based on selection
  if (isCash) {
      addTermLine("Forma de pago: Efectivo / Transferencia (Bonificación aplicada)", true);
  } else if (isInstallments) {
      addTermLine(`Forma de pago: Plan ${quote.installments} Cuotas Sin Interés (Bonif. ${bonusPercent}%)`, true, colorBlue);
  } else {
      addTermLine("Forma de pago: A consultar", true);
  }

  const fileName = client.id === 0 ? `Presupuesto_${quote.id}.pdf` : `Presupuesto_${quote.id}_${client.apellido}.pdf`;
  doc.save(fileName);
};

export const generateOrderCommandPDF = (quote: Quote, client: Client): void => {
  if (!window.jspdf) return;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  
  const pageWidth = 210;
  const marginX = 15;
  const contentWidth = pageWidth - (marginX * 2);
  
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, 297, 'F');

  doc.setFillColor(0, 0, 0);
  doc.rect(0, 0, pageWidth, 25, 'F');
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text("ORDEN DE PEDIDO / COMANDA", marginX, 16);
  
  doc.setFontSize(12);
  doc.text(`PEDIDO #${quote.id}`, pageWidth - marginX - 40, 16);

  let y = 40;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(12);
  doc.text(`CLIENTE: ${client.nombre.toUpperCase()} ${client.apellido.toUpperCase()}`, marginX, y);
  y += 6;
  
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  if (client.localidad) {
      doc.text(`LOCALIDAD: ${client.localidad.toUpperCase()}`, marginX, y);
      y += 6;
  }
  
  doc.setFont("helvetica", "bold");
  const shippingText = quote.deliveryLocation ? `RETIRO: ${quote.deliveryLocation}` : (quote.costoEnvio > 0 || quote.freeShipping ? "ENVÍO A DOMICILIO" : "A COORDINAR");
  doc.text(shippingText, marginX, y);
  y += 10;

  const tableRows = quote.items.map(item => {
      let medidas = `${item.ancho}x${item.alto} cm`;
      if (item.forma === BastidorShape.CIRCULAR) {
          medidas = `Ø ${item.ancho} cm`;
      }
      return [
          item.cantidad,
          medidas,
          `${item.tipo} - ${item.forma}`,
          item.tela || 'Algodón'
      ];
  });

  (doc as any).autoTable({
      startY: y,
      head: [["CANT", "MEDIDA", "MODELO", "TELA"]],
      body: tableRows,
      theme: 'grid',
      headStyles: { 
          fillColor: [0, 0, 0], 
          textColor: [255, 255, 255], 
          fontStyle: 'bold', 
          halign: 'center',
          fontSize: 12
      },
      bodyStyles: { 
          textColor: [0, 0, 0], 
          fontSize: 12, 
          cellPadding: 6,
          valign: 'middle'
      },
      columnStyles: {
          0: { cellWidth: 20, halign: 'center', fontStyle: 'bold', fontSize: 14 }, 
          1: { cellWidth: 40, fontStyle: 'bold' },
          2: { cellWidth: 'auto' }, 
          3: { cellWidth: 40 }
      },
      margin: { left: marginX, right: marginX }
  });

  y = (doc as any).lastAutoTable.finalY + 15;

  if (quote.observaciones) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("OBSERVACIONES / NOTAS DE TALLER:", marginX, y);
      y += 5;
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.rect(marginX, y, contentWidth, 30);
      doc.text(doc.splitTextToSize(quote.observaciones, contentWidth - 4), marginX + 2, y + 6);
      y += 40;
  }

  doc.setFontSize(10);
  doc.text("CONTROL DE ARMADO:", marginX, y);
  y += 8;
  doc.rect(marginX, y, 5, 5); doc.text("Corte", marginX + 8, y + 4);
  doc.rect(marginX + 40, y, 5, 5); doc.text("Ensamblado", marginX + 48, y + 4);
  doc.rect(marginX + 80, y, 5, 5); doc.text("Tensado", marginX + 88, y + 4);
  doc.rect(marginX + 120, y, 5, 5); doc.text("Embalaje", marginX + 128, y + 4);

  doc.save(`Comanda_${quote.id}_${client.apellido}.pdf`);
};

export const generateFinancialReport = (year: number, data: any): void => {
    if (!window.jspdf) {
      alert('Error: La librería PDF no se ha cargado correctamente.');
      return;
    }
  
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];
  
    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');
  
    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
  
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text("REPORTE FINANCIERO ANUAL", marginX, 20);
    
    doc.setFontSize(12);
    doc.text(year.toString(), 210 - marginX - 20, 20);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 180, 40, 2, 2, 'F');
    
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("TOTAL INGRESOS", marginX + 10, 50);
    doc.text("TOTAL PEDIDOS", marginX + 70, 50);
    doc.text("TICKET PROMEDIO", marginX + 130, 50);

    doc.setFontSize(16);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(`$${data.totalRevenue.toLocaleString()}`, marginX + 10, 60);
    doc.text(data.totalOrders.toString(), marginX + 70, 60);
    doc.text(`$${data.averageTicket.toLocaleString()}`, marginX + 130, 60);

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("MEJOR PERIODO", marginX + 10, 70);
    doc.setFontSize(12);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(data.bestMonth.name || '-', marginX + 10, 76);

    const tableData = data.monthlyBreakdown.map((m: any) => [
        m.label,
        `$${m.revenue.toLocaleString()}`,
        m.orders,
        `${m.averageTicket.toLocaleString()}`,
        `${m.growth > 0 ? '+' : ''}${m.growth.toFixed(1)}%`
    ]);

    (doc as any).autoTable({
        startY: 90,
        head: [['PERIODO', 'INGRESOS', 'PEDIDOS', 'TICKET PROM', 'CRECIMIENTO']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        margin: { left: marginX, right: marginX }
    });
    
    doc.save(`Reporte_Financiero_${year}.pdf`);
};

export const generateSupplierReport = (supplier: Supplier, transactions: SupplierTransaction[]) => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text(`CUENTA CORRIENTE: ${supplier.name.toUpperCase()}`, marginX, 20);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 180, 25, 2, 2, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("CONTACTO", marginX + 5, 48);
    doc.text("SALDO ACTUAL", marginX + 90, 48);
    
    doc.setFontSize(12);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(supplier.contact || 'N/A', marginX + 5, 55);
    
    const balanceText = supplier.balance === 0 ? '$0 (Al día)' : supplier.balance > 0 ? `$${supplier.balance.toLocaleString()} (Deuda)` : `$${Math.abs(supplier.balance).toLocaleString()} (A favor)`;
    doc.text(balanceText, marginX + 90, 55);

    const tableData = transactions.map(t => [
        new Date(t.date).toLocaleDateString(),
        t.type === 'purchase' ? 'COMPRA' : 'PAGO',
        t.description,
        t.type === 'purchase' ? `$${t.amount.toLocaleString()}` : '-',
        t.type === 'payment' ? `$${t.amount.toLocaleString()}` : '-'
    ]);

    (doc as any).autoTable({
        startY: 75,
        head: [['FECHA', 'TIPO', 'DETALLE', 'DEBE (Compra)', 'HABER (Pago)']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        margin: { left: marginX, right: marginX }
    });

    doc.save(`Cuenta_Proveedor_${supplier.name}.pdf`);
};

export const generateExpensesReport = (expenses: Expense[], title: string = 'Reporte de Gastos') => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text(title.toUpperCase(), marginX, 20);

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 60, 20, 2, 2, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("TOTAL GASTOS", marginX + 5, 48);
    doc.setFontSize(14);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(`$${total.toLocaleString()}`, marginX + 5, 55);

    const tableData = expenses.map(e => [
        new Date(e.date).toLocaleDateString(),
        e.category,
        e.description,
        `$${e.amount.toLocaleString()}`
    ]);

    (doc as any).autoTable({
        startY: 70,
        head: [['FECHA', 'CATEGORÍA', 'DESCRIPCIÓN', 'MONTO']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        columnStyles: { 3: { halign: 'right', fontStyle: 'bold' } },
        margin: { left: marginX, right: marginX }
    });

    doc.save(`Gastos_Operativos.pdf`);
};

export const generateStockReport = (inventory: { dim: string, qty: number }[]) => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text("REPORTE DE STOCK ACTUAL", marginX, 20);
    doc.setFontSize(12);
    doc.text(new Date().toLocaleDateString(), 210 - marginX - 30, 20);

    const totalUnits = inventory.reduce((acc, i) => acc + i.qty, 0);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 180, 25, 2, 2, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("TOTAL UNIDADES", marginX + 5, 48);
    doc.text("TOTAL REFERENCIAS", marginX + 60, 48);
    
    doc.setFontSize(14);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(totalUnits.toString(), marginX + 5, 56);
    doc.text(inventory.length.toString(), marginX + 60, 56);

    const tableData = inventory.map(item => [
        item.dim,
        item.qty.toString(),
        item.qty < 5 ? 'BAJO STOCK' : 'OK'
    ]);

    (doc as any).autoTable({
        startY: 75,
        head: [['MEDIDA', 'CANTIDAD', 'ESTADO']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        margin: { left: marginX, right: marginX },
        didParseCell: (data: any) => {
             if (data.section === 'body' && data.column.index === 2) {
                 if (data.cell.raw === 'BAJO STOCK') {
                     data.cell.styles.textColor = [220, 38, 38]; 
                     data.cell.styles.fontStyle = 'bold';
                 } else {
                     data.cell.styles.textColor = [22, 163, 74]; 
                 }
             }
        }
    });

    doc.save(`Reporte_Stock_${new Date().toISOString().split('T')[0]}.pdf`);
};

export const generateClientReport = (clients: Client[]) => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text("LISTADO DE CLIENTES", marginX, 20);
    doc.setFontSize(12);
    doc.text(new Date().toLocaleDateString(), 210 - marginX - 30, 20);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 180, 20, 2, 2, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("TOTAL CLIENTES REGISTRADOS", marginX + 5, 48);
    
    doc.setFontSize(14);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(clients.length.toString(), marginX + 5, 55);

    const tableData = clients.map(c => [
        `${c.nombre} ${c.apellido}`,
        c.telefono || '-',
        c.email || '-',
        c.localidad || '-',
        c.direccion || '-'
    ]);

    (doc as any).autoTable({
        startY: 65,
        head: [['NOMBRE', 'TELÉFONO', 'EMAIL', 'LOCALIDAD', 'DIRECCIÓN']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack, fontSize: 8 },
        margin: { left: marginX, right: marginX }
    });

    doc.save(`Listado_Clientes_${new Date().toISOString().split('T')[0]}.pdf`);
};

export const generateCrossCheckReport = (check: InvoiceCrossCheck) => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text(`CONTROL CRUZADO DE FACTURA`, marginX, 20);
    doc.setFontSize(12);
    doc.text(check.invoiceNumber, 210 - marginX - 50, 20);

    doc.setFillColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.roundedRect(marginX, 40, 180, 25, 2, 2, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("TOTAL FACTURA (CARGADO)", marginX + 5, 48);
    doc.text("TOTAL CALCULADO", marginX + 70, 48);
    doc.text("DIFERENCIA", marginX + 130, 48);
    
    doc.setFontSize(14);
    doc.setTextColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.text(`$${check.expectedTotal.toLocaleString()}`, marginX + 5, 56);
    doc.text(`$${check.calculatedTotal.toLocaleString()}`, marginX + 70, 56);

    const diff = check.difference;
    if (Math.abs(diff) < 500) doc.setTextColor(0, 150, 0); 
    else doc.setTextColor(200, 0, 0); 
    doc.text(`$${diff.toLocaleString()}`, marginX + 130, 56);

    const tableData = check.items.map(item => [
        `${item.width}x${item.height}`,
        item.quantity.toString(),
        `$${item.unitPrice.toLocaleString()}`,
        `$${item.subtotal.toLocaleString()}`
    ]);

    (doc as any).autoTable({
        startY: 75,
        head: [['MEDIDA', 'CANTIDAD', 'PRECIO UNIT.', 'SUBTOTAL']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        margin: { left: marginX, right: marginX }
    });

    doc.save(`Control_Factura_${check.invoiceNumber}.pdf`);
};

export const generateCrossCheckListReport = (checks: InvoiceCrossCheck[]) => {
    if (!window.jspdf) return alert('PDF lib not loaded');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const marginX = 15;
    const colorBeige = [238, 232, 220]; 
    const colorBlack = [20, 20, 20];
    const colorWhite = [255, 255, 255];

    doc.setFillColor(colorBeige[0], colorBeige[1], colorBeige[2]);
    doc.rect(0, 0, 210, 297, 'F');

    doc.setFillColor(colorBlack[0], colorBlack[1], colorBlack[2]);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(colorWhite[0], colorWhite[1], colorWhite[2]);
    doc.text(`REPORTE DE AUDITORÍAS (CONTROL CRUZADO)`, marginX, 20);
    doc.setFontSize(12);
    doc.text(new Date().toLocaleDateString(), 210 - marginX - 30, 20);

    const tableData = checks.map(check => [
        new Date(check.date).toLocaleDateString(),
        check.invoiceNumber,
        `$${check.expectedTotal.toLocaleString()}`,
        `$${check.calculatedTotal.toLocaleString()}`,
        `$${check.difference.toLocaleString()}`
    ]);

    (doc as any).autoTable({
        startY: 40,
        head: [['FECHA', 'FACTURA', 'ESPERADO', 'CALCULADO', 'DIFERENCIA']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: colorBlack, textColor: colorWhite },
        bodyStyles: { fillColor: colorWhite, textColor: colorBlack },
        margin: { left: marginX, right: marginX },
        didParseCell: (data: any) => {
             if (data.section === 'body' && data.column.index === 4) {
                 const rawVal = data.cell.raw.replace('$','').replace('.','').replace(',','');
                 if (Math.abs(Number(rawVal)) > 500) {
                     data.cell.styles.textColor = [220, 38, 38];
                     data.cell.styles.fontStyle = 'bold';
                 }
             }
        }
    });

    doc.save(`Reporte_Auditorias_${Date.now()}.pdf`);
};
