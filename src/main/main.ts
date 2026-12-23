import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import log from 'electron-log';
// @ts-ignore
import initSqlJs from 'sql.js';
type SqlJsDatabase = any;

// Setup logging
log.transports.file.level = 'debug';
log.transports.console.level = 'debug';
log.info('=== App starting ===');
log.info('App path:', app.getAppPath());
log.info('User data:', app.getPath('userData'));
log.info('Is packaged:', app.isPackaged);

let mainWindow: BrowserWindow | null = null;
let db: SqlJsDatabase | null = null;
let dbPath: string = '';

// Get database path
function getDatabasePath(): string {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'vlxd.db');
}

// Save database to file
function saveDatabase() {
  if (db && dbPath) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
    log.info('Database saved');
  }
}

// Initialize database
async function initDatabase(): Promise<SqlJsDatabase> {
  dbPath = getDatabasePath();
  log.info('Database path:', dbPath);
  
  // Ensure directory exists
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Initialize SQL.js
  log.info('Initializing SQL.js...');
  const SQL = await initSqlJs();
  log.info('SQL.js initialized');

  let database: SqlJsDatabase;
  
  // Load existing database or create new
  if (fs.existsSync(dbPath)) {
    log.info('Loading existing database...');
    const fileBuffer = fs.readFileSync(dbPath);
    database = new SQL.Database(fileBuffer);
  } else {
    log.info('Creating new database...');
    database = new SQL.Database();
  }

  // Create tables
  createTables(database);
  
  // Save after initialization
  const data = database.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
  
  log.info('Database ready');
  return database;
}

function createTables(database: SqlJsDatabase) {
  log.info('Creating tables...');
  database.run(`
    CREATE TABLE IF NOT EXISTS product_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      group_id INTEGER REFERENCES product_groups(id),
      base_unit TEXT NOT NULL,
      default_price REAL DEFAULT 0,
      min_stock REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS carriers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      position TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      is_default INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS inventory_lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_number TEXT UNIQUE NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id),
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      quantity_initial REAL NOT NULL,
      quantity_remaining REAL NOT NULL,
      unit_cost REAL NOT NULL,
      received_date DATE NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      supplier_id INTEGER REFERENCES suppliers(id),
      order_date DATE NOT NULL,
      total_amount REAL DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      customer_id INTEGER REFERENCES customers(id),
      order_date DATE NOT NULL,
      total_amount REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      profit REAL DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      lot_id INTEGER REFERENCES inventory_lots(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      unit_cost REAL DEFAULT 0,
      amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cash_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_number TEXT UNIQUE NOT NULL,
      transaction_type TEXT NOT NULL,
      transaction_date DATE NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'CASH',
      reference_type TEXT,
      reference_id INTEGER,
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      carrier_id INTEGER REFERENCES carriers(id),
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expense_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS document_sequences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_type TEXT NOT NULL,
      current_date TEXT NOT NULL,
      current_number INTEGER DEFAULT 0,
      UNIQUE(doc_type, current_date)
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT
    );
  `);

  // Insert default data
  const result = database.exec("SELECT COUNT(*) as count FROM warehouses");
  const count = result.length > 0 ? result[0].values[0][0] as number : 0;
  
  if (count === 0) {
    database.run(`INSERT INTO warehouses (code, name, is_default, is_active) VALUES ('KHO01', 'Kho chính', 1, 1)`);
    database.run(`INSERT INTO expense_types (code, name) VALUES ('DIEN', 'Tiền điện')`);
    database.run(`INSERT INTO expense_types (code, name) VALUES ('XANG', 'Tiền xăng')`);
    database.run(`INSERT INTO expense_types (code, name) VALUES ('LUONG', 'Tiền lương')`);
    database.run(`INSERT INTO expense_types (code, name) VALUES ('KHAC', 'Chi phí khác')`);
    database.run(`INSERT INTO settings (key, value) VALUES ('company_name', 'Showroom Trường Thịnh')`);
    database.run(`INSERT INTO settings (key, value) VALUES ('company_phone', '0967398812')`);
    log.info('Default data inserted');
  }
  
  log.info('Tables created');
}

// Create main window
function createWindow() {
  log.info('Creating window...');
  
  const preloadPath = path.join(__dirname, 'preload.js');
  log.info('Preload path:', preloadPath);
  
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: preloadPath
    }
  });

  mainWindow.once('ready-to-show', () => {
    log.info('Window ready');
    mainWindow?.show();
    mainWindow?.focus();
  });

  // Load content
  if (app.isPackaged) {
    const indexPath = path.join(__dirname, '../renderer/index.html');
    log.info('Loading:', indexPath);
    mainWindow.loadFile(indexPath);
  } else {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-fail-load', (_, errorCode, errorDescription) => {
    log.error('Load failed:', errorCode, errorDescription);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC handlers
ipcMain.handle('db:select', (_, sql: string, params?: any[]) => {
  if (!db) throw new Error('Database not initialized');
  try {
    const stmt = db.prepare(sql);
    if (params) stmt.bind(params);
    
    const results: any[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push(row);
    }
    stmt.free();
    return results;
  } catch (error) {
    log.error('DB Select Error:', error);
    throw error;
  }
});

ipcMain.handle('db:execute', (_, sql: string, params?: any[]) => {
  if (!db) throw new Error('Database not initialized');
  try {
    if (params) {
      db.run(sql, params);
    } else {
      db.run(sql);
    }
    
    // Get last insert rowid
    const result = db.exec("SELECT last_insert_rowid() as id, changes() as changes");
    const lastInsertRowid = result.length > 0 ? result[0].values[0][0] as number : 0;
    const changes = result.length > 0 ? result[0].values[0][1] as number : 0;
    
    // Auto-save after write operations
    saveDatabase();
    
    return { lastInsertRowid, changes };
  } catch (error) {
    log.error('DB Execute Error:', error);
    throw error;
  }
});

ipcMain.handle('db:exec', (_, sql: string) => {
  if (!db) throw new Error('Database not initialized');
  try {
    db.run(sql);
    saveDatabase();
  } catch (error) {
    log.error('DB Exec Error:', error);
    throw error;
  }
});

// App lifecycle
app.whenReady().then(async () => {
  log.info('App ready');
  try {
    db = await initDatabase();
    createWindow();
  } catch (error: any) {
    log.error('Startup error:', error);
    dialog.showErrorBox('Lỗi khởi động', `${error.message}\n\nLog: ${log.transports.file.getFile().path}`);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  log.info('Closing');
  saveDatabase();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Auto-save every 30 seconds
setInterval(saveDatabase, 30000);

process.on('uncaughtException', (error) => {
  log.error('Uncaught:', error);
  dialog.showErrorBox('Lỗi', error.message);
});

log.info('Main script loaded');
