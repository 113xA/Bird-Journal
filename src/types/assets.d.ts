declare module '*.sql' {
  const sql: string;
  export default sql;
}

declare module '@/db/journal/migrations/migrations' {
  const migrations: {
    journal: { entries: { idx: number; when: number; tag: string; breakpoints: boolean }[] };
    migrations: Record<string, string>;
  };
  export default migrations;
}

/** Side-effect CSS imports (web only), bundled by Metro. */
declare module '*.css';
