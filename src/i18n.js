// -----------------------------------------------------------------------------
// Every text the container produces, in the four languages of the Gladys
// interface: feature names, messages, widget texts. German says "du",
// Spanish "usted". The words follow the Gladys interface
// (front/src/config/i18n); brand and model names are never translated.
//
// A device integration does not receive the language of the user: the
// `language` field of the configuration picks it (French by default). The
// widgets receive it with each request.
// -----------------------------------------------------------------------------

/** Feature names, fixed when the user adds the device to Gladys. */
export const NAMES = {
  en: {
    battery_level: 'Battery level',
    energy_stored: 'Energy remaining',
    input_power: 'Input power',
    output_power: 'Output power',
    time_remaining: 'Time to empty or full',
    temperature: 'Temperature',
    charging: 'Charging',
    input_detected: 'Input detected',
    usb_port: 'USB ports',
    v12_port: '12V ports',
    ac_port: 'AC outlets',
  },
  fr: {
    battery_level: 'Niveau de batterie',
    energy_stored: 'Énergie restante',
    input_power: "Puissance d'entrée",
    output_power: 'Puissance de sortie',
    time_remaining: 'Temps avant vide ou plein',
    temperature: 'Température',
    charging: 'En charge',
    input_detected: 'Entrée détectée',
    usb_port: 'Ports USB',
    v12_port: 'Ports 12 V',
    ac_port: 'Prises AC',
  },
  de: {
    battery_level: 'Batteriestand',
    energy_stored: 'Verbleibende Energie',
    input_power: 'Eingangsleistung',
    output_power: 'Ausgangsleistung',
    time_remaining: 'Zeit bis leer oder voll',
    temperature: 'Temperatur',
    charging: 'Lädt',
    input_detected: 'Eingang erkannt',
    usb_port: 'USB-Anschlüsse',
    v12_port: '12-V-Anschlüsse',
    ac_port: 'AC-Steckdosen',
  },
  es: {
    battery_level: 'Nivel de batería',
    energy_stored: 'Energía restante',
    input_power: 'Potencia de entrada',
    output_power: 'Potencia de salida',
    time_remaining: 'Tiempo hasta vacío o lleno',
    temperature: 'Temperatura',
    charging: 'Cargando',
    input_detected: 'Entrada detectada',
    usb_port: 'Puertos USB',
    v12_port: 'Puertos 12 V',
    ac_port: 'Tomas AC',
  },
};

/** Messages: connection status, actions, commands. */
export const MESSAGES = {
  notConfigured: {
    en: 'Enter the address of your Yeti in the configuration.',
    fr: "Saisissez l'adresse de votre Yeti dans la configuration.",
    de: 'Gib die Adresse deines Yeti in der Konfiguration ein.',
    es: 'Introduzca la dirección de su Yeti en la configuración.',
  },
  invalidHosts: {
    en: 'Invalid address: {hosts}. Enter an IP address or a host name.',
    fr: 'Adresse invalide : {hosts}. Saisissez une adresse IP ou un nom d’hôte.',
    de: 'Ungültige Adresse: {hosts}. Gib eine IP-Adresse oder einen Hostnamen ein.',
    es: 'Dirección no válida: {hosts}. Introduzca una dirección IP o un nombre de host.',
  },
  unreachable: {
    en: 'No Yeti answers ({reason}). Check that it is on and on the Wi-Fi.',
    fr: 'Aucun Yeti ne répond ({reason}). Vérifiez qu’il est allumé et connecté au Wi-Fi.',
    de: 'Kein Yeti antwortet ({reason}). Prüfe, ob er eingeschaltet und im WLAN ist.',
    es: 'Ningún Yeti responde ({reason}). Compruebe que está encendido y conectado al Wi-Fi.',
  },
  connected: {
    en: '{count} Yeti found: {names}.',
    fr: '{count} Yeti trouvé(s) : {names}.',
    de: '{count} Yeti gefunden: {names}.',
    es: '{count} Yeti encontrado(s): {names}.',
  },
  controlDisabled: {
    en: 'Port control is off: tick “Allow port control” in the configuration.',
    fr: 'Le pilotage des ports est désactivé : cochez « Autoriser le pilotage des ports » dans la configuration.',
    de: 'Die Portsteuerung ist aus: Aktiviere „Portsteuerung erlauben“ in der Konfiguration.',
    es: 'El control de los puertos está desactivado: active «Permitir el control de los puertos» en la configuración.',
  },
  unknownDevice: {
    en: 'This Yeti is unknown or does not answer: check its address in the configuration.',
    fr: 'Ce Yeti est inconnu ou ne répond pas : vérifiez son adresse dans la configuration.',
    de: 'Dieser Yeti ist unbekannt oder antwortet nicht: Prüfe seine Adresse in der Konfiguration.',
    es: 'Este Yeti es desconocido o no responde: compruebe su dirección en la configuración.',
  },
  noPort: {
    en: 'This Yeti does not report this port.',
    fr: 'Ce Yeti ne remonte pas ce port.',
    de: 'Dieser Yeti meldet diesen Anschluss nicht.',
    es: 'Este Yeti no informa de este puerto.',
  },
  noPortChosen: {
    en: 'Choose at least one port to switch on or off.',
    fr: 'Choisissez au moins un port à allumer ou éteindre.',
    de: 'Wähle mindestens einen Anschluss zum Ein- oder Ausschalten.',
    es: 'Elija al menos un puerto para encender o apagar.',
  },
  commandFailed: {
    en: 'The Yeti did not apply the command ({reason}).',
    fr: "Le Yeti n'a pas appliqué la commande ({reason}).",
    de: 'Der Yeti hat den Befehl nicht ausgeführt ({reason}).',
    es: 'El Yeti no aplicó la orden ({reason}).',
  },
  portRefused: {
    en: 'The Yeti kept its state for: {ports} (empty battery or overload?).',
    fr: "Le Yeti n'a pas changé l'état de : {ports} (batterie vide ou surcharge ?).",
    de: 'Der Yeti hat den Zustand nicht geändert für: {ports} (Akku leer oder Überlast?).',
    es: 'El Yeti no cambió el estado de: {ports} (¿batería vacía o sobrecarga?).',
  },
  initFailed: {
    en: 'The integration could not start: see its logs.',
    fr: "L'intégration n'a pas pu démarrer : consultez ses journaux.",
    de: 'Die Integration konnte nicht starten: Sieh dir ihre Protokolle an.',
    es: 'La integración no pudo iniciarse: consulte sus registros.',
  },
};

/** Texts of the dashboard widget. */
export const WIDGET_TEXT = {
  battery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  input: { en: 'Input', fr: 'Entrée', de: 'Eingang', es: 'Entrada' },
  output: { en: 'Output', fr: 'Sortie', de: 'Ausgang', es: 'Salida' },
  toFull: { en: 'Full in', fr: 'Plein dans', de: 'Voll in', es: 'Lleno en' },
  toEmpty: { en: 'Empty in', fr: 'Vide dans', de: 'Leer in', es: 'Vacío en' },
  stored: {
    en: 'Energy remaining',
    fr: 'Énergie restante',
    de: 'Restenergie',
    es: 'Energía restante',
  },
  temperature: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  state: { en: 'State', fr: 'État', de: 'Zustand', es: 'Estado' },
  charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  discharging: { en: 'On battery', fr: 'Sur batterie', de: 'Im Akkubetrieb', es: 'Con batería' },
  offline: { en: 'Not answering', fr: 'Ne répond pas', de: 'Antwortet nicht', es: 'No responde' },
  usb: { en: 'USB', fr: 'USB', de: 'USB', es: 'USB' },
  v12: { en: '12V', fr: '12 V', de: '12 V', es: '12 V' },
  ac: { en: 'AC', fr: 'AC', de: 'AC', es: 'AC' },
  notConfigured: {
    en: 'Enter the address of your Yeti in the configuration of the integration.',
    fr: "Saisissez l'adresse de votre Yeti dans la configuration de l'intégration.",
    de: 'Gib die Adresse deines Yeti in der Konfiguration der Integration ein.',
    es: 'Introduzca la dirección de su Yeti en la configuración de la integración.',
  },
  noData: {
    en: 'No answer from the Yeti yet.',
    fr: 'Pas encore de réponse du Yeti.',
    de: 'Noch keine Antwort vom Yeti.',
    es: 'Todavía no hay respuesta del Yeti.',
  },
};

/** Labels of the ports in the messages and the widget buttons. */
export const PORT_LABELS = {
  usb_port: WIDGET_TEXT.usb,
  v12_port: WIDGET_TEXT.v12,
  ac_port: WIDGET_TEXT.ac,
};

/**
 * Pick a language of a multi-language text and fill its `{placeholders}`.
 * @param {Record<string, string>} text
 * @param {string} language
 * @param {Record<string, string | number>} [values]
 */
export function t(text, language, values = {}) {
  const template = text[language] ?? text.en;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    values[key] === undefined ? match : String(values[key]),
  );
}

/**
 * The four languages of a text, with its placeholders filled.
 * @param {Record<string, string>} text
 * @param {Record<string, string | number | Record<string, string>>} [values]
 *   a multi-language value is localized per language
 */
export function all(text, values = {}) {
  const result = {};
  for (const language of Object.keys(text)) {
    const localized = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        value && typeof value === 'object' ? (value[language] ?? value.en) : value,
      ]),
    );
    result[language] = t(text, language, localized);
  }
  return result;
}

/** The name of a feature in the configured language. */
export function featureName(key, language) {
  return (NAMES[language] ?? NAMES.fr)[key];
}
