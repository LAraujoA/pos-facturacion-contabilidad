/**
 * Configuración dinámica de la API para el frontend.
 * Toma el host actual automáticamente para funcionar tanto en localhost como en red local.
 * Déjala en '' si deseas operar exclusivamente en modo localStorage.
 */
const apiHost = window.location.hostname || 'localhost';
window.PERLA_API_URL = `http://${apiHost}:3000`;