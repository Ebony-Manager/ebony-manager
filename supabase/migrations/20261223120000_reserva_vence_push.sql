-- «Reservas por vencer» también llega al celular (en el iPhone, la notificación abre la app instalada; el correo no). Carlos, 22 dic.
update public.notification_types set default_push = true where key = 'reserva_vence';
