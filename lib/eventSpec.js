// event_specs arrives with migration 017. Until it is applied the app works as before, without event specs.
export const noSpecTable = (error) => ['PGRST205', '42P01'].includes(error?.code);
export const SPEC_BUCKET = 'event-specs';
export const SPEC_PATH = /^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/;
export const SPEC_ACCEPT = 'application/pdf,image/*';
