
export const exportToCSV = (data: any[], filename: string, columns: { header: string, key: string }[]) => {
  if (!data || data.length === 0) {
    alert("No hay datos para exportar.");
    return;
  }

  // 1. Create Header Row
  const headers = columns.map(c => c.header).join(',');
  
  // 2. Create Rows
  const rows = data.map(row => {
    return columns.map(col => {
      let cell = row[col.key];
      
      // Handle nested properties (e.g., 'client.name') if needed, though mostly flat here
      // Handle null/undefined
      if (cell === null || cell === undefined) cell = '';
      
      // Convert to string
      cell = String(cell);
      
      // Escape quotes and wrap in quotes if it contains comma or newline
      if (cell.search(/("|,|\n)/g) >= 0) {
        cell = `"${cell.replace(/"/g, '""')}"`;
      }
      return cell;
    }).join(',');
  });

  // 3. Combine
  const csvContent = [headers, ...rows].join('\n');

  // 4. Create Blob with BOM for Excel UTF-8 compatibility
  const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
  
  // 5. Trigger Download
  const link = document.createElement("a");
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};
