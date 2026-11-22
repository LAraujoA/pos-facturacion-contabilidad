import sql from 'mssql/msnodesqlv8.js';

let pool;

export async function connectDB() {
  if (pool) return pool;
  try {
    pool = await sql.connect({
      connectionString:
        'Server=(localdb)\\MSSQLLocalDB;Database=PerlaDeOriente_ERP;Trusted_Connection=Yes;Driver={ODBC Driver 17 for SQL Server};',
    });
    console.log('✅ SQL Server Conectado: PerlaDeOriente_ERP');
  } catch {
    pool = await sql.connect({
      connectionString:
        'Server=localhost;Database=PerlaDeOriente_ERP;Trusted_Connection=Yes;Driver={ODBC Driver 17 for SQL Server};',
    });
    console.log('✅ SQL Server Conectado (localhost): PerlaDeOriente_ERP');
  }
  return pool;
}

export async function getPool() {
  return await connectDB();
}

export { sql };