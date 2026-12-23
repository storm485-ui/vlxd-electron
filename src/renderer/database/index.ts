// Database wrapper for renderer process
// Uses Electron IPC to communicate with main process

declare global {
  interface Window {
    electronAPI: {
      db: {
        select: <T = any>(sql: string, params?: any[]) => Promise<T[]>;
        execute: (sql: string, params?: any[]) => Promise<{ changes: number; lastInsertRowid: number }>;
        exec: (sql: string) => Promise<void>;
      };
    };
  }
}

export const db = {
  async select<T = any>(sql: string, params?: any[]): Promise<T[]> {
    return window.electronAPI.db.select<T>(sql, params);
  },
  
  async execute(sql: string, params?: any[]): Promise<{ changes: number; lastInsertRowid: number }> {
    return window.electronAPI.db.execute(sql, params);
  },
  
  async exec(sql: string): Promise<void> {
    return window.electronAPI.db.exec(sql);
  }
};

// Generate document number: XX-YYYYMMDD-XXX
export async function generateDocNumber(docType: string): Promise<string> {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  
  // Get or create sequence
  const existing = await db.select<{ current_number: number }>(
    `SELECT current_number FROM document_sequences WHERE doc_type = ? AND current_date = ?`,
    [docType, today]
  );
  
  let nextNumber: number;
  if (existing.length > 0) {
    nextNumber = existing[0].current_number + 1;
    await db.execute(
      `UPDATE document_sequences SET current_number = ? WHERE doc_type = ? AND current_date = ?`,
      [nextNumber, docType, today]
    );
  } else {
    nextNumber = 1;
    await db.execute(
      `INSERT INTO document_sequences (doc_type, current_date, current_number) VALUES (?, ?, ?)`,
      [docType, today, nextNumber]
    );
  }
  
  return `${docType}-${today}-${String(nextNumber).padStart(3, '0')}`;
}
