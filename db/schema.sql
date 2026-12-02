/* PERLA DE ORIENTE - Esquema SQL Server
   POS + Facturación + Contabilidad (partida doble)

   Ejecutar con SSMS o:
   sqlcmd -S localhost -U sa -P "TuPassword" -i db\schema.sql */

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF DB_ID('PerlaDeOriente') IS NULL
BEGIN
    CREATE DATABASE PerlaDeOriente;
END;
GO

USE PerlaDeOriente;
GO

DROP PROCEDURE IF EXISTS dbo.sp_RegistrarVenta;
GO

DROP TABLE IF EXISTS
    dbo.CierresPeriodo,
    dbo.MovimientosInventario,
    dbo.VentaDetalles,
    dbo.AsientoLineas,
    dbo.AsientosContables,
    dbo.Ventas,
    dbo.SecuenciasComprobantes,
    dbo.Productos,
    dbo.Clientes,
    dbo.CuentasContables,
    dbo.ParametrosFiscales;
GO

IF TYPE_ID('dbo.VentaItemDto') IS NULL
BEGIN
    CREATE TYPE dbo.VentaItemDto AS TABLE
    (
        ProductoId INT NOT NULL,
        Cantidad   INT NOT NULL
    );
END;
GO

/* 1. Parámetros fiscales (fila única) */
CREATE TABLE dbo.ParametrosFiscales
(
    Id                    INT NOT NULL,
    TasaIva               DECIMAL(5,4)  NOT NULL,
    TasaRetencion         DECIMAL(5,4)  NOT NULL,
    BaseMinimaRetencion   DECIMAL(18,2) NOT NULL,
    EmpresaNombre         NVARCHAR(150) NOT NULL,
    EmpresaNit            VARCHAR(20)   NOT NULL,
    EmpresaNrc            VARCHAR(20)   NOT NULL,
    Giro                  NVARCHAR(250) NULL,
    Direccion             NVARCHAR(250) NULL,
    Telefono              NVARCHAR(50)  NULL,
    Email                 NVARCHAR(100) NULL,
    CONSTRAINT PK_ParametrosFiscales PRIMARY KEY (Id),
    CONSTRAINT CK_ParametrosFiscales_Id CHECK (Id = 1),
    CONSTRAINT CK_Parametros_TasaIva CHECK (TasaIva >= 0),
    CONSTRAINT CK_Parametros_Ret CHECK (TasaRetencion >= 0)
);
GO

INSERT dbo.ParametrosFiscales
    (Id, TasaIva, TasaRetencion, BaseMinimaRetencion, EmpresaNombre, EmpresaNit, EmpresaNrc, Giro, Direccion, Telefono, Email)
VALUES
    (1, 0.1300, 0.0100, 100.00,
     N'Perla de Oriente',
     '0614-180726-101-5', '254321-0',
     N'Venta al por mayor y menor de muebles, artículos y electrodomésticos para el hogar',
     N'Av. Roosevelt Sur #402, San Miguel, El Salvador',
     N'+503 2661-8900', N'facturacion@perlaoriente.com.sv');
GO

/* 2. Plan de cuentas */
CREATE TABLE dbo.CuentasContables
(
    Codigo      VARCHAR(10)   NOT NULL,
    SubCodigo   VARCHAR(10)   NOT NULL DEFAULT '',
    Nombre      NVARCHAR(120) NOT NULL,
    SubNombre   NVARCHAR(120) NULL,
    Tipo        VARCHAR(20)   NOT NULL,
    SaldoNormal VARCHAR(10)   NOT NULL,
    Activa      BIT           NOT NULL DEFAULT 1,
    CONSTRAINT PK_CuentasContables PRIMARY KEY (Codigo, SubCodigo),
    CONSTRAINT CK_Cuentas_Tipo CHECK (Tipo IN ('ACTIVO','PASIVO','PATRIMONIO','INGRESOS','COSTOS','GASTOS')),
    CONSTRAINT CK_Cuentas_Saldo CHECK (SaldoNormal IN ('DEUDOR','ACREEDOR'))
);
GO

INSERT dbo.CuentasContables (Codigo, SubCodigo, Nombre, SubNombre, Tipo, SaldoNormal) VALUES
 ('1101','110101',N'Efectivo y Equivalentes',N'Caja General - Terminal POS 01','ACTIVO','DEUDOR'),
 ('1101','110102',N'Efectivo y Equivalentes',N'Bancos / Pasarela de Tarjetas POS','ACTIVO','DEUDOR'),
 ('1102','110201',N'Cuentas y Documentos por Cobrar',N'Clientes Nacionales - Crédito Comercial','ACTIVO','DEUDOR'),
 ('1105','110501',N'Pagos a Cuenta y Retenciones de Impuesto',N'IVA Crédito Fiscal','ACTIVO','DEUDOR'),
 ('1105','110502',N'Pagos a Cuenta y Retenciones de Impuesto',N'Remanente IVA Crédito Fiscal','ACTIVO','DEUDOR'),
 ('1105','110503',N'Pagos a Cuenta y Retenciones de Impuesto',N'Anticipo IVA Retenido 1% (Gran Contribuyente)','ACTIVO','DEUDOR'),
 ('1201','120101',N'Inventarios',N'Mercaderías','ACTIVO','DEUDOR'),
 ('2107','210701',N'Impuestos por Pagar',N'Débito Fiscal IVA (13%)','PASIVO','ACREEDOR'),
 ('3101','310101',N'Capital',N'Capital Social','PATRIMONIO','ACREEDOR'),
 ('5101','510101',N'Ingresos por Actividades Ordinarias',N'Ventas de Mercaderías','INGRESOS','ACREEDOR'),
 ('5101','510102',N'Ingresos por Actividades Ordinarias',N'Devoluciones sobre Ventas','INGRESOS','DEUDOR'),
 ('6101','610101',N'Costo de Ventas',N'Costo de Mercaderías Vendidas','COSTOS','DEUDOR'),
 ('7101','710101',N'Gastos de Administración',N'Gastos Generales','GASTOS','DEUDOR'),
 ('7102','710101',N'Gastos de Ventas',N'Gastos Comerciales','GASTOS','DEUDOR'),
 ('1105','110504',N'Pagos a Cuenta y Retenciones de Impuesto',N'Pago a cuenta del ISR 1.75%','ACTIVO','DEUDOR'),
 ('1301','130101',N'Propiedad, Planta y Equipo',N'Mobiliario y equipo de oficina','ACTIVO','DEUDOR'),
 ('1301','130102',N'Propiedad, Planta y Equipo',N'Depreciación acumulada de mobiliario','ACTIVO','ACREEDOR'),
 ('1302','130201',N'Propiedad, Planta y Equipo',N'Equipo de transporte','ACTIVO','DEUDOR'),
 ('1302','130202',N'Propiedad, Planta y Equipo',N'Depreciación acumulada de equipo de transporte','ACTIVO','ACREEDOR'),
 ('2108','210801',N'Retenciones y cuotas por pagar',N'ISSS por pagar','PASIVO','ACREEDOR'),
 ('2108','210802',N'Retenciones y cuotas por pagar',N'AFP por pagar','PASIVO','ACREEDOR'),
 ('2109','210901',N'Sueldos por pagar',N'Sueldos y salarios por pagar','PASIVO','ACREEDOR'),
 ('2107','210704',N'Impuestos por Pagar',N'Impuesto sobre la renta por pagar','PASIVO','ACREEDOR'),
 ('3103','310301',N'Pérdidas y Ganancias',N'Pérdidas y Ganancias','PATRIMONIO','ACREEDOR'),
 ('7101','710103',N'Gastos de Administración',N'Sueldos y salarios','GASTOS','DEUDOR'),
 ('7101','710104',N'Gastos de Administración',N'Cuotas patronales ISSS y AFP','GASTOS','DEUDOR'),
 ('7101','710105',N'Gastos de Administración',N'Gasto por depreciación','GASTOS','DEUDOR'),
 ('8101','810101',N'Impuesto sobre la renta',N'ISR pago a cuenta 1.75%','GASTOS','DEUDOR');
GO

/* 3. Productos / inventario */
CREATE TABLE dbo.Productos
(
    ProductoId    INT IDENTITY(1,1) NOT NULL,
    Codigo        VARCHAR(20)   NOT NULL,
    Nombre        NVARCHAR(150) NOT NULL,
    Descripcion   NVARCHAR(400) NULL,
    Categoria     NVARCHAR(50)  NOT NULL,
    PrecioBase    DECIMAL(18,2) NOT NULL,
    CostoUnitario DECIMAL(18,2) NOT NULL,
    Stock         INT           NOT NULL,
    Garantia      NVARCHAR(150) NULL,
    Activo        BIT           NOT NULL DEFAULT 1,
    CreadoEn      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_Productos PRIMARY KEY (ProductoId),
    CONSTRAINT UQ_Productos_Codigo UNIQUE (Codigo),
    CONSTRAINT CK_Productos_Precio CHECK (PrecioBase >= 0),
    CONSTRAINT CK_Productos_Costo  CHECK (CostoUnitario >= 0),
    CONSTRAINT CK_Productos_Stock  CHECK (Stock >= 0)
);
GO

/* Los costos son de ejemplo (75% del precio). Ajustar a los reales. */
INSERT dbo.Productos (Codigo, Nombre, Descripcion, Categoria, PrecioBase, CostoUnitario, Stock, Garantia) VALUES
 ('MUB-001',N'Juego de Sala Modular L-Shape "Milano"',N'Tapizado de lino, espuma de alta densidad',N'Muebles',749.00,561.75,5,N'2 años en estructura de madera'),
 ('MUB-002',N'Juego de Comedor 6 Puestos "Caoba Imperial"',N'Madera sólida de caoba, acabado mate',N'Muebles',589.00,441.75,4,N'2 años en acabados y estructura'),
 ('MUB-003',N'Cama Queen Size Ortopédica "Confort Real"',N'Colchón euro-top con resortes independientes',N'Muebles',430.00,322.50,8,N'5 años en colchón ortopédico'),
 ('MUB-004',N'Ropero Closet 4 Puertas con Espejo "Roble"',N'Diseño modular con gaveteros interiores',N'Muebles',315.00,236.25,6,N'1 año en herrajes'),
 ('LNB-001',N'Refrigeradora Inverter 14 Cu.Ft. No Frost Mabe',N'Ahorro de energía hasta 45%',N'Línea Blanca',625.00,468.75,7,N'10 años en compresor, 1 año total'),
 ('LNB-002',N'Lavadora Carga Frontal 18 Kg Whirlpool Smart',N'Tecnología 6th Sense, vapor desinfectante',N'Línea Blanca',699.00,524.25,5,N'10 años en motor, 1 año en componentes'),
 ('LNB-003',N'Cocina a Gas 6 Quemadores con Horno Panorámico',N'Encendido eléctrico, parrillas de hierro',N'Línea Blanca',379.00,284.25,9,N'1 año de fábrica'),
 ('LNB-004',N'Microondas Grill 1.4 Cu.Ft. Panasonic Inverter',N'Cocción homogénea con dorador de cuarzo',N'Línea Blanca',145.00,108.75,12,N'1 año de fábrica'),
 ('TEC-001',N'Smart TV 55" 4K UHD Samsung Crystal HDR',N'Procesador Crystal 4K, sistema Tizen',N'Tecnología',489.00,366.75,10,N'1 año de garantía oficial Samsung'),
 ('TEC-002',N'Smart TV 65" QLED 4K LG ThinQ AI',N'Color cuántico, 120Hz, HDMI 2.1',N'Tecnología',849.00,636.75,4,N'1 año de garantía oficial LG'),
 ('TEC-003',N'Barra de Sonido 300W JBL con Subwoofer',N'Dolby Digital, Bluetooth 5.0, HDMI ARC',N'Tecnología',195.00,146.25,11,N'1 año de garantía JBL'),
 ('TEC-004',N'Aire Acondicionado Mini Split Inverter 12,000 BTU',N'SEER 18, gas R410A, filtro antibacterial',N'Tecnología',439.00,329.25,6,N'5 años en compresor, 1 año en tarjeta');
GO

/* 4. Clientes */
CREATE TABLE dbo.Clientes
(
    ClienteId           INT IDENTITY(1,1) NOT NULL,
    Nombre              NVARCHAR(150) NULL,
    RazonSocial         NVARCHAR(200) NULL,
    Dui                 VARCHAR(9) NULL,
    Nit                 VARCHAR(14) NULL,
    Nrc                 VARCHAR(8) NULL,
    Giro                NVARCHAR(200) NULL,
    Direccion           NVARCHAR(250) NULL,
    EsGranContribuyente BIT NOT NULL DEFAULT 0,
    CreadoEn            DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_Clientes PRIMARY KEY (ClienteId),
    CONSTRAINT CK_Clientes_Dui CHECK (Dui IS NULL OR (LEN(Dui) = 9 AND Dui NOT LIKE '%[^0-9]%')),
    CONSTRAINT CK_Clientes_Nit CHECK (Nit IS NULL OR (LEN(Nit) IN (9,14) AND Nit NOT LIKE '%[^0-9]%')),
    CONSTRAINT CK_Clientes_Nrc CHECK (Nrc IS NULL OR (LEN(Nrc) BETWEEN 1 AND 8 AND Nrc NOT LIKE '%[^0-9]%'))
);
GO

CREATE UNIQUE INDEX UQ_Clientes_Dui ON dbo.Clientes(Dui) WHERE Dui IS NOT NULL;
CREATE UNIQUE INDEX UQ_Clientes_Nit ON dbo.Clientes(Nit) WHERE Nit IS NOT NULL;
GO

INSERT dbo.Clientes (Nombre, RazonSocial, Nit, Nrc, Giro, Direccion, EsGranContribuyente) VALUES
 (N'Consumidor Final', N'Cliente Mostrador / Consumidor Final', NULL, NULL, NULL, NULL, 0),
 (NULL, N'Distribuidora Electrohogar La Unión, S.A. de C.V.', '06141807261015', '2543210', N'Comercio general', N'San Miguel, El Salvador', 1);
GO

/* 5. Secuencias de comprobantes (reinicio anual) */
CREATE TABLE dbo.SecuenciasComprobantes
(
    TipoDte           CHAR(2) NOT NULL,
    Establecimiento   CHAR(4) NOT NULL,
    PuntoVenta        CHAR(4) NOT NULL,
    Anio              INT NOT NULL,
    UltimoCorrelativo BIGINT NOT NULL,
    CONSTRAINT PK_Secuencias PRIMARY KEY (TipoDte, Establecimiento, PuntoVenta, Anio),
    CONSTRAINT CK_Secuencias_Tipo CHECK (TipoDte IN ('01','03')),
    CONSTRAINT CK_Secuencias_Corr CHECK (UltimoCorrelativo >= 0 AND UltimoCorrelativo <= 999999999999999)
);
GO

INSERT dbo.SecuenciasComprobantes (TipoDte, Establecimiento, PuntoVenta, Anio, UltimoCorrelativo) VALUES
 ('01','M001','P001',YEAR(GETDATE()),0),
 ('03','M001','P001',YEAR(GETDATE()),0);
GO

/* 6. Ventas. NumeroControl = DTE-01-M001P001-000000000000001 */
CREATE TABLE dbo.Ventas
(
    VentaId         BIGINT IDENTITY(1,1) NOT NULL,
    NumeroControl   AS ('DTE-' + TipoDte + '-' + Establecimiento + PuntoVenta + '-' + RIGHT('000000000000000' + CONVERT(VARCHAR(15), Correlativo), 15)) PERSISTED,
    DteUuid         UNIQUEIDENTIFIER NOT NULL,
    TipoDte         CHAR(2) NOT NULL,
    Establecimiento CHAR(4) NOT NULL,
    PuntoVenta      CHAR(4) NOT NULL,
    Correlativo     BIGINT NOT NULL,
    ClienteId       INT NOT NULL,
    FormaPago       VARCHAR(10) NOT NULL,
    PlazoCredito    NVARCHAR(50) NULL,
    FechaEmision    DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    BaseGravada     DECIMAL(18,2) NOT NULL,
    IvaDebito       DECIMAL(18,2) NOT NULL,
    SubtotalConIva  DECIMAL(18,2) NOT NULL,
    Retencion1      DECIMAL(18,2) NOT NULL DEFAULT 0,
    TotalPagar      DECIMAL(18,2) NOT NULL,
    EsSimulado      BIT NOT NULL DEFAULT 1,
    Estado          VARCHAR(10) NOT NULL DEFAULT 'EMITIDA',
    CONSTRAINT PK_Ventas PRIMARY KEY (VentaId),
    CONSTRAINT UQ_Ventas_NumeroControl UNIQUE (NumeroControl),
    CONSTRAINT UQ_Ventas_DteUuid UNIQUE (DteUuid),
    CONSTRAINT FK_Ventas_Cliente FOREIGN KEY (ClienteId) REFERENCES dbo.Clientes(ClienteId),
    CONSTRAINT CK_Ventas_Tipo CHECK (TipoDte IN ('01','03')),
    CONSTRAINT CK_Ventas_Pago CHECK (FormaPago IN ('cash','card','credit')),
    CONSTRAINT CK_Ventas_Retencion CHECK (Retencion1 >= 0 AND (Retencion1 = 0 OR TipoDte = '03')),
    CONSTRAINT CK_Ventas_Estado CHECK (Estado IN ('EMITIDA','ANULADA'))
);
GO

CREATE INDEX IX_Ventas_Fecha ON dbo.Ventas(FechaEmision DESC);
GO

/* 7. Detalle de ventas (snapshots de precio y costo) */
CREATE TABLE dbo.VentaDetalles
(
    VentaDetalleId BIGINT IDENTITY(1,1) NOT NULL,
    VentaId        BIGINT NOT NULL,
    ProductoId     INT NOT NULL,
    Cantidad       INT NOT NULL,
    PrecioUnitario DECIMAL(18,2) NOT NULL,
    CostoUnitario  DECIMAL(18,2) NOT NULL,
    LineBase       DECIMAL(18,2) NOT NULL,
    LineIva        DECIMAL(18,2) NOT NULL,
    LineTotal      DECIMAL(18,2) NOT NULL,
    CONSTRAINT PK_VentaDetalles PRIMARY KEY (VentaDetalleId),
    CONSTRAINT FK_VD_Venta FOREIGN KEY (VentaId) REFERENCES dbo.Ventas(VentaId) ON DELETE CASCADE,
    CONSTRAINT FK_VD_Producto FOREIGN KEY (ProductoId) REFERENCES dbo.Productos(ProductoId),
    CONSTRAINT CK_VD_Cantidad CHECK (Cantidad > 0)
);
GO

/* 8. Libro Diario y líneas (partida doble) */
CREATE TABLE dbo.AsientosContables
(
    AsientoId     BIGINT IDENTITY(1,1) NOT NULL,
    NumeroAsiento INT NOT NULL,
    VentaId       BIGINT NULL,
    Fecha         DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    Glosa         NVARCHAR(500) NOT NULL,
    TotalDebe     DECIMAL(18,2) NOT NULL,
    TotalHaber    DECIMAL(18,2) NOT NULL,
    Cuadrado      AS (CONVERT(BIT, CASE WHEN ABS(TotalDebe - TotalHaber) < 0.01 THEN 1 ELSE 0 END)) PERSISTED,
    CONSTRAINT PK_Asientos PRIMARY KEY (AsientoId),
    CONSTRAINT UQ_Asientos_Numero UNIQUE (NumeroAsiento),
    CONSTRAINT FK_Asientos_Venta FOREIGN KEY (VentaId) REFERENCES dbo.Ventas(VentaId),
    CONSTRAINT CK_Asientos_Cuadrado CHECK (ABS(TotalDebe - TotalHaber) < 0.01)
);
GO

CREATE TABLE dbo.AsientoLineas
(
    LineaId      BIGINT IDENTITY(1,1) NOT NULL,
    AsientoId    BIGINT NOT NULL,
    Linea        INT NOT NULL,
    CuentaCodigo VARCHAR(10) NOT NULL,
    SubCodigo    VARCHAR(10) NOT NULL,
    Debe         DECIMAL(18,2) NOT NULL DEFAULT 0,
    Haber        DECIMAL(18,2) NOT NULL DEFAULT 0,
    CONSTRAINT PK_AsientoLineas PRIMARY KEY (LineaId),
    CONSTRAINT UQ_AsientoLinea UNIQUE (AsientoId, Linea),
    CONSTRAINT FK_AL_Asiento FOREIGN KEY (AsientoId) REFERENCES dbo.AsientosContables(AsientoId) ON DELETE CASCADE,
    CONSTRAINT FK_AL_Cuenta FOREIGN KEY (CuentaCodigo, SubCodigo) REFERENCES dbo.CuentasContables(Codigo, SubCodigo),
    CONSTRAINT CK_AL_Monto CHECK (Debe >= 0 AND Haber >= 0 AND NOT (Debe > 0 AND Haber > 0))
);
GO

/* Rechaza partidas descuadradas (diferencia de $0.01 o más) aunque el encabezado venga manipulado. */
CREATE TRIGGER dbo.tr_AsientoLineas_Cuadre
ON dbo.AsientoLineas
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM (
            SELECT AsientoId FROM inserted
            UNION
            SELECT AsientoId FROM deleted
        ) touched
        JOIN dbo.AsientosContables a ON a.AsientoId = touched.AsientoId
        CROSS APPLY (
            SELECT ISNULL(SUM(Debe), 0) AS Debe, ISNULL(SUM(Haber), 0) AS Haber
            FROM dbo.AsientoLineas
            WHERE AsientoId = a.AsientoId
        ) s
        WHERE ABS(s.Debe - s.Haber) >= 0.01
           OR ABS(a.TotalDebe - s.Debe) >= 0.01
           OR ABS(a.TotalHaber - s.Haber) >= 0.01
    )
    BEGIN
        THROW 50012, 'La partida no cuadra: la diferencia entre debe y haber es de $0.01 o más.', 1;
    END
END;
GO

/* Las partidas registradas no se borran: se anulan con una partida de reversión. */
CREATE TRIGGER dbo.tr_Asientos_NoEliminar
ON dbo.AsientosContables
INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50013, 'No se pueden eliminar partidas ya registradas. Registre una partida de reversión.', 1;
END;
GO

/* Un solo cierre. FechaDesde/FechaHasta delimitan el período que queda bloqueado. */
CREATE TABLE dbo.CierresPeriodo
(
    Id          INT NOT NULL CONSTRAINT PK_CierresPeriodo PRIMARY KEY,
    FechaDesde  DATE NOT NULL,
    FechaHasta  DATE NOT NULL,
    CerradoEn   DATETIME2 NOT NULL CONSTRAINT DF_Cierres_Fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Cierres_Unico CHECK (Id = 1),
    CONSTRAINT CK_Cierres_Rango CHECK (FechaDesde <= FechaHasta)
);
GO

/* 9. Movimientos de inventario (auditoría) */
CREATE TABLE dbo.MovimientosInventario
(
    MovimientoId   BIGINT IDENTITY(1,1) NOT NULL,
    ProductoId     INT NOT NULL,
    Fecha          DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    Tipo           VARCHAR(12) NOT NULL,
    Cantidad       INT NOT NULL,
    CostoUnitario  DECIMAL(18,2) NULL,
    StockPosterior INT NOT NULL,
    DocumentoRef   NVARCHAR(40) NULL,
    CONSTRAINT PK_Movimientos PRIMARY KEY (MovimientoId),
    CONSTRAINT FK_Mov_Producto FOREIGN KEY (ProductoId) REFERENCES dbo.Productos(ProductoId),
    CONSTRAINT CK_Mov_Tipo CHECK (Tipo IN ('COMPRA','VENTA','AJUSTE','DEVOLUCION'))
);
GO

/* 10. Procedure: registrar venta completa en UNA transacción */
CREATE PROCEDURE dbo.sp_RegistrarVenta
    @TipoDte      CHAR(2),
    @ClienteId    INT,
    @FormaPago    VARCHAR(10),
    @PlazoCredito NVARCHAR(50) = NULL,
    @EsSimulado   BIT = 1,
    @Items        dbo.VentaItemDto READONLY,
    @NuevaVentaId BIGINT OUTPUT,
    @NumeroControl NVARCHAR(40) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TasaIva DECIMAL(5,4), @TasaRet DECIMAL(5,4), @BaseMin DECIMAL(18,2), @EsGran BIT;

    BEGIN TRY
        BEGIN TRAN;

        IF @TipoDte NOT IN ('01','03')
            THROW 50001, 'TipoDte debe ser 01 (Factura) o 03 (CCF).', 1;

        IF @FormaPago NOT IN ('cash','card','credit')
            THROW 50002, 'FormaPago debe ser cash, card o credit.', 1;

        SELECT @TasaIva = TasaIva,
               @TasaRet = TasaRetencion,
               @BaseMin = BaseMinimaRetencion
        FROM dbo.ParametrosFiscales
        WHERE Id = 1;

        SELECT @EsGran = EsGranContribuyente
        FROM dbo.Clientes
        WHERE ClienteId = @ClienteId;

        IF @EsGran IS NULL
            THROW 50003, 'Cliente no existe.', 1;

        IF EXISTS (
            SELECT 1
            FROM dbo.CierresPeriodo
            WHERE CAST(GETDATE() AS DATE) BETWEEN FechaDesde AND FechaHasta
        )
            THROW 50011, 'El período está cerrado. No se permiten movimientos con fecha dentro del período cerrado.', 1;

        /* Stock */
        IF EXISTS (
            SELECT 1
            FROM (SELECT ProductoId, SUM(Cantidad) AS Qty FROM @Items GROUP BY ProductoId) q
            JOIN dbo.Productos p ON p.ProductoId = q.ProductoId
            WHERE q.Qty > p.Stock
        )
            THROW 50004, 'Stock insuficiente para uno o más productos.', 1;

        /* Secuencia con bloqueo para evitar duplicados concurrentes */
        DECLARE @Corr TABLE (Valor BIGINT);
        UPDATE dbo.SecuenciasComprobantes WITH (UPDLOCK, HOLDLOCK)
            SET UltimoCorrelativo = UltimoCorrelativo + 1
            OUTPUT inserted.UltimoCorrelativo INTO @Corr(Valor)
        WHERE TipoDte = @TipoDte
          AND Establecimiento = 'M001'
          AND PuntoVenta = 'P001'
          AND Anio = YEAR(GETDATE());

        IF NOT EXISTS (SELECT 1 FROM @Corr)
            THROW 50005, 'No hay secuencia configurada para este tipo de documento y año.', 1;

        DECLARE @Correlativo BIGINT = (SELECT Valor FROM @Corr);

        /* Totales por línea.
           Tipo 01 (consumidor final): PrecioBase es el precio al público con IVA incluido.
           La base se obtiene dividiendo entre 1.13 y el débito fiscal es la diferencia.
           Tipo 03 (CCF): PrecioBase es la base gravada y el IVA se suma. */
        DECLARE @Det TABLE
        (
            ProductoId     INT NOT NULL,
            Cantidad       INT NOT NULL,
            PrecioUnitario DECIMAL(18,2) NOT NULL,
            CostoUnitario  DECIMAL(18,2) NOT NULL,
            LineBase       DECIMAL(18,2) NOT NULL,
            LineIva        DECIMAL(18,2) NOT NULL,
            LineTotal      DECIMAL(18,2) NOT NULL
        );

        INSERT @Det (ProductoId, Cantidad, PrecioUnitario, CostoUnitario, LineBase, LineIva, LineTotal)
        SELECT
            p.ProductoId,
            i.Cantidad,
            p.PrecioBase,
            p.CostoUnitario,
            CASE
                WHEN @TipoDte = '01' THEN ROUND(ROUND(p.PrecioBase * i.Cantidad, 2) / (1 + @TasaIva), 2)
                ELSE ROUND(p.PrecioBase * i.Cantidad, 2)
            END,
            CASE
                WHEN @TipoDte = '01' THEN
                    ROUND(p.PrecioBase * i.Cantidad, 2)
                    - ROUND(ROUND(p.PrecioBase * i.Cantidad, 2) / (1 + @TasaIva), 2)
                ELSE ROUND(ROUND(p.PrecioBase * i.Cantidad, 2) * @TasaIva, 2)
            END,
            CASE
                WHEN @TipoDte = '01' THEN ROUND(p.PrecioBase * i.Cantidad, 2)
                ELSE ROUND(p.PrecioBase * i.Cantidad, 2)
                     + ROUND(ROUND(p.PrecioBase * i.Cantidad, 2) * @TasaIva, 2)
            END
        FROM @Items i
        JOIN dbo.Productos p ON p.ProductoId = i.ProductoId;

        DECLARE @Base DECIMAL(18,2) = (SELECT ISNULL(SUM(LineBase), 0) FROM @Det);
        DECLARE @Iva DECIMAL(18,2) = (SELECT ISNULL(SUM(LineIva), 0) FROM @Det);
        DECLARE @Retencion DECIMAL(18,2) =
            CASE WHEN @TipoDte = '03' AND @EsGran = 1 AND @Base >= @BaseMin
                 THEN ROUND(@Base * @TasaRet, 2) ELSE 0 END;
        DECLARE @Subtotal DECIMAL(18,2) = @Base + @Iva;
        DECLARE @Total DECIMAL(18,2) = @Subtotal - @Retencion;
        DECLARE @CostoTotal DECIMAL(18,2) =
            (SELECT ISNULL(SUM(ROUND(CostoUnitario * Cantidad, 2)), 0) FROM @Det);

        /* Venta */
        INSERT dbo.Ventas
            (DteUuid, TipoDte, Establecimiento, PuntoVenta, Correlativo,
             ClienteId, FormaPago, PlazoCredito, BaseGravada, IvaDebito,
             SubtotalConIva, Retencion1, TotalPagar, EsSimulado)
        VALUES
            (NEWID(), @TipoDte, 'M001', 'P001', @Correlativo,
             @ClienteId, @FormaPago, @PlazoCredito, @Base, @Iva,
             @Subtotal, @Retencion, @Total, @EsSimulado);

        SET @NuevaVentaId = SCOPE_IDENTITY();
        SELECT @NumeroControl = NumeroControl FROM dbo.Ventas WHERE VentaId = @NuevaVentaId;

        /* Detalle con snapshot de precio y costo */
        INSERT dbo.VentaDetalles
            (VentaId, ProductoId, Cantidad, PrecioUnitario, CostoUnitario, LineBase, LineIva, LineTotal)
        SELECT @NuevaVentaId, ProductoId, Cantidad, PrecioUnitario, CostoUnitario, LineBase, LineIva, LineTotal
        FROM @Det;

        /* Descuento de stock + movimiento */
        UPDATE p
            SET Stock = p.Stock - q.Qty
        FROM dbo.Productos p
        JOIN (SELECT ProductoId, SUM(Cantidad) AS Qty FROM @Items GROUP BY ProductoId) q
          ON q.ProductoId = p.ProductoId;

        INSERT dbo.MovimientosInventario
            (ProductoId, Tipo, Cantidad, CostoUnitario, StockPosterior, DocumentoRef)
        SELECT p.ProductoId, 'VENTA', -q.Qty, p.CostoUnitario, p.Stock, @NumeroControl
        FROM dbo.Productos p
        JOIN (SELECT ProductoId, SUM(Cantidad) AS Qty FROM @Items GROUP BY ProductoId) q
          ON q.ProductoId = p.ProductoId;

        /* Partida de diario en partida doble */
        DECLARE @CuentaDebe VARCHAR(10), @SubDebe VARCHAR(10);
        SELECT @CuentaDebe = CASE @FormaPago WHEN 'credit' THEN '1102' ELSE '1101' END,
               @SubDebe    = CASE @FormaPago
                                WHEN 'credit' THEN '110201'
                                WHEN 'card'   THEN '110102'
                                ELSE '110101' END;

        DECLARE @Lineas TABLE
        (
            Linea INT, CuentaCodigo VARCHAR(10), SubCodigo VARCHAR(10),
            Debe DECIMAL(18,2), Haber DECIMAL(18,2)
        );

        INSERT @Lineas (Linea, CuentaCodigo, SubCodigo, Debe, Haber) VALUES
            (1, @CuentaDebe, @SubDebe, @Total, 0);

        IF @Retencion > 0
            INSERT @Lineas (Linea, CuentaCodigo, SubCodigo, Debe, Haber) VALUES
                (2, '1105', '110503', @Retencion, 0);

        INSERT @Lineas (Linea, CuentaCodigo, SubCodigo, Debe, Haber) VALUES
            (3, '5101', '510101', 0, @Base),
            (4, '2107', '210701', 0, @Iva),
            (5, '6101', '610101', @CostoTotal, 0),
            (6, '1201', '120101', 0, @CostoTotal);

        DECLARE @DebeSum DECIMAL(18,2) = (SELECT ISNULL(SUM(Debe), 0) FROM @Lineas);
        DECLARE @HaberSum DECIMAL(18,2) = (SELECT ISNULL(SUM(Haber), 0) FROM @Lineas);

        IF ABS(@DebeSum - @HaberSum) >= 0.01
            THROW 50012, 'La partida no cuadra: la diferencia entre debe y haber es de $0.01 o más.', 1;

        DECLARE @Glosa NVARCHAR(500) =
            CONCAT(N'Venta ', @NumeroControl, N' según ',
                   CASE @TipoDte WHEN '03' THEN N'CCF' ELSE N'Factura de Consumidor Final' END,
                   CASE WHEN @Retencion > 0 THEN N' con retención 1% de IVA' ELSE N'' END);

        DECLARE @EntryNumber INT = ISNULL((SELECT MAX(NumeroAsiento) FROM dbo.AsientosContables), 0) + 1;

        INSERT dbo.AsientosContables (NumeroAsiento, VentaId, Glosa, TotalDebe, TotalHaber)
        VALUES (@EntryNumber, @NuevaVentaId, @Glosa, @DebeSum, @HaberSum);

        DECLARE @AsientoId BIGINT = SCOPE_IDENTITY();

        INSERT dbo.AsientoLineas (AsientoId, Linea, CuentaCodigo, SubCodigo, Debe, Haber)
        SELECT @AsientoId, Linea, CuentaCodigo, SubCodigo, Debe, Haber FROM @Lineas;

        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRAN;
        THROW;
    END CATCH;
END;
GO
