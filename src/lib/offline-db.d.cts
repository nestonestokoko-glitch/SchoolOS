export interface OfflineStore {
  execute(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
  transaction<T>(fn: (connection: { execute(sql: string, params?: unknown[]): Promise<[unknown, unknown]> }) => Promise<T>): Promise<T>;
}
export function getStore(): Promise<OfflineStore>;
