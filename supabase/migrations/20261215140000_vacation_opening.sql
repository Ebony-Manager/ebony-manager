-- Saldo inicial de vacaciones (lo cumplido y no gozado antes de que la planilla viviera en la app, ene-2026) y desde
-- qué fecha se acumula el período en curso. Ver computeVacationAccrualCore: saldo corriente = saldo inicial + 9.09%
-- de lo ganado desde esa fecha − lo pagado de vacación.
alter table public.payroll_employees
  add column if not exists vacation_opening_cents integer check (vacation_opening_cents is null or vacation_opening_cents >= 0),
  add column if not exists vacation_opening_from date;
