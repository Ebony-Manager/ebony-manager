"use client";

import * as React from "react";

/**
 * Cuántas notificaciones sin leer tiene quien usa la app: lo pone `AppShell` y lo lee la campana del encabezado de
 * cada pantalla en el teléfono (`PageHeader`).
 */
const NoticesContext = React.createContext(0);

export function NoticesProvider({ count, children }: { count: number; children: React.ReactNode }) {
  return <NoticesContext.Provider value={count}>{children}</NoticesContext.Provider>;
}

export const useUnreadNotices = () => React.useContext(NoticesContext);
