
# Estructura de Base de Datos - CADDRE CRM

## 1. Base de Datos
**Tipo:** Híbrida (LocalStorage + Firebase Firestore).
**Estrategia:** Documental (NoSQL).

## 2. Tablas (Colecciones) y Campos

### A. Clientes (`clients`)
*Almacena la información de contacto y estado del cliente.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `number` | Identificador único (Timestamp). PK. |
| **sellerId** | `string` | Email del vendedor asignado. |
| **nombre** | `string` | Nombre del cliente. |
| **apellido** | `string` | Apellido del cliente. |
| **dni** | `string` | DNI o CUIT. |
| **email** | `string` | Correo electrónico. |
| **telefono** | `string` | Número para WhatsApp. |
| **localidad** | `string` | Ciudad de residencia. |
| **direccion** | `string` | Dirección de envío. |
| **rating** | `number` | Calificación (1-5 estrellas). |
| **notas** | `array` | Historial de notas (`ClientNote`). |
| **tasks** | `array` | Tareas pendientes (`Task`). |
| **journeyStage** | `number` | Etapa en el embudo de marketing (0-5). |
| **lastJourneyEmailDate** | `date` | Fecha último mail de secuencia enviado. |
| **lastPromoSentDate** | `date` | Fecha última campaña masiva enviada. |

### B. Cotizaciones (`quotes`)
*Registra presupuestos y ventas cerradas.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `number` | Número de pedido visible (ej. 1024). |
| **clientId** | `number` | ID del cliente asociado. |
| **sellerId** | `string` | Email del vendedor que generó la venta. |
| **fecha** | `date` | Fecha de creación. |
| **items** | `array` | Lista de productos (`ancho`, `alto`, `tipo`, `cantidad`, `precio`). |
| **total** | `number` | Monto final de la operación. |
| **estado** | `enum` | `Pendiente`, `Enviada`, `Aceptada`, `Rechazada`. |
| **productionStatus** | `enum` | `En Cola`, `En Taller`, `Embalado`, `Listo`, `Despachado`, `Entregado`. |
| **costoEnvio** | `number` | Costo de logística cobrado. |
| **deliveryLocation** | `string` | Punto de retiro o envío a domicilio. |
| **paymentMode** | `string` | `cash` (Efectivo) o `installments` (Cuotas). |
| **trackingNumber** | `string` | Código de seguimiento de transporte. |
| **netProfit** | `number` | Ganancia neta calculada (Snapshot al vender). |

### C. Proveedores (`suppliers`)
*Gestión de acreedores y cuentas corrientes.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `number` | ID único. |
| **name** | `string` | Razón social. |
| **category** | `string` | Rubro (Maderas, Telas, etc.). |
| **balance** | `number` | Saldo actual de la cuenta corriente. |

### D. Movimientos Proveedor (`supplier_tx`)
*Libro diario de compras y pagos.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `string` | UUID. |
| **supplierId** | `number` | ID del proveedor. |
| **type** | `string` | `purchase` (Compra/Factura) o `payment` (Pago). |
| **amount** | `number` | Monto de la transacción. |
| **date** | `string` | Fecha del movimiento (YYYY-MM-DD). |
| **description** | `string` | Detalle (ej. "Factura A-001"). |

### E. Stock (`stock`)
*Kardex de inventario físico.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `string` | UUID. |
| **width** | `number` | Ancho del bastidor. |
| **height** | `number` | Alto del bastidor. |
| **quantity** | `number` | Cantidad movida. |
| **type** | `enum` | `IN` (Entrada/Producción) o `OUT` (Salida/Venta). |

### F. Gastos Operativos (`expenses`)
*Salidas de caja generales.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `string` | UUID. |
| **category** | `enum` | `Transporte`, `Impuestos`, `Sueldos`, `Varios`. |
| **amount** | `number` | Monto del gasto. |
| **description** | `string` | Detalle. |

### G. Equipo (`team`)
*Usuarios y vendedores del sistema.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `string` | UUID. |
| **fullName** | `string` | Nombre completo. |
| **email** | `string` | Email de acceso (Login). |
| **password** | `string` | Contraseña. |
| **role** | `enum` | `Gerencia`, `Vendedor`, `Logística`, `Taller`. |
| **isProfileComplete** | `boolean` | Si completó sus datos personales. |
| **commissionScale** | `array` | Tabla de comisiones (solo vendedores). |
| **payments** | `array` | Historial de pagos de sueldo/comisión. |

### H. Marketing (`marketing_config`)
*Configuración del viaje de fidelización.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **id** | `string` | UUID paso. |
| **stage** | `number` | Orden en la secuencia. |
| **dayOffset** | `number` | Días a esperar desde el alta. |
| **subject** | `string` | Asunto del correo. |
| **body** | `string` | Cuerpo del mensaje. |

### I. Notificaciones (`notifications`)
*Alertas internas y menciones.*

| Campo | Tipo | Descripción |
|-------|------|-------------|
| **toUserEmail** | `string` | Destinatario. |
| **fromUser** | `string` | Remitente. |
| **message** | `string` | Texto. |
| **read** | `boolean` | Estado de lectura. |
