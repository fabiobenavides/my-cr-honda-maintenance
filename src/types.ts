export const HONDA_MODELS = [
  'Civic',
  'CR-V',
  'HR-V',
  'Pilot',
  'Accord',
  'City',
  'Otros',
] as const;

export type HondaModel = (typeof HONDA_MODELS)[number];

export interface OdometerReading {
  /** Día de Costa Rica (AAAA-MM-DD). */
  date: string;
  km: number;
  /** Lectura previa: permite corregir una lectura manual del mismo día. */
  minimumKm: number;
  /** Solo para lecturas derivadas del historial; no se copian al odómetro manual. */
  source?: 'inspection' | 'marchamo';
}

export interface Vehicle {
  brand: 'Honda';
  dealerId: 'faco';
  model: HondaModel;
  modelOther?: string;
  year: number;
  currentKm: number;
  /** Promedio manual hasta tener dos fechas distintas. */
  avgKmPerMonth: number;
  odometer?: { startingKm: number; readings: OdometerReading[] };
  updatedAt: string;
  /**
   * Cuándo se registró el carro en la app (ISO). Base para los recordatorios por
   * tiempo si todavía no hay servicios. Ausente en datos antiguos (se usa updatedAt).
   */
  registeredAt?: string;
  /** Número de placa, opcional. Ya normalizado (mayúsculas, sin espacios). */
  plate?: string;
  /** URIs locales de fotos opcionales del vehículo. */
  photoUris?: string[];
}

export interface ServiceRecord {
  id: string;
  date: string;
  km: number;
  workshop: string;
  cost: number;
  serviceCode: string;
  includesRadiator?: boolean;
  /** Intervalo elegido al registrar este servicio, desde su km real. Legado: ausente. */
  nextIntervalKm?: number;
  /** Ids de tareas hechas. Ausente = todas hechas (registros antiguos). */
  completedTaskIds?: string[];
  /** URIs locales de fotos opcionales del servicio (factura, escaneo, etc.). */
  photoUris?: string[];
}

/**
 * Arreglo independiente: algo que se le hizo al carro fuera del plan de la
 * agencia (una llanta, una batería, un golpe...). Se registra cuando pasa y
 * no afecta el cálculo de las revisiones por kilometraje.
 */
export interface RepairRecord {
  id: string;
  /** Fecha ISO (AAAA-MM-DD). */
  date: string;
  /** Qué se le hizo, en texto libre. */
  description: string;
  /** Monto en colones. */
  cost: number;
  /** Taller o lugar, opcional. */
  workshop?: string;
  /** Kilometraje al momento del arreglo, opcional. */
  km?: number;
  /** URIs locales de fotos opcionales (factura, el repuesto, el daño...). */
  photoUris?: string[];
}

export function vehicleLabel(vehicle: Vehicle): string {
  const model = vehicle.model === 'Otros' ? vehicle.modelOther?.trim() || 'Otros' : vehicle.model;
  return `${vehicle.brand} ${model} ${vehicle.year}`;
}

export const INSPECTION_SEVERITIES = ['Leve', 'Grave', 'Peligrosa'] as const;
export type InspectionSeverity = (typeof INSPECTION_SEVERITIES)[number];

export interface InspectionRecord {
  id: string;
  /** Día en Costa Rica (AAAA-MM-DD). */
  date: string;
  type: 'initial' | 'partial' | 'full';
  /** Todos los intentos de seguimiento apuntan a la inspección inicial. */
  initialId?: string;
  result: 'passed' | 'failed';
  cost: number;
  km?: number;
  defects: { severity: InspectionSeverity; description: string }[];
  photoUris?: string[];
  /** Vigencia de aprobación o fecha indicada para el seguimiento, según el resultado. */
  officialDate?: string;
  /** Placa normalizada en la fecha del registro. */
  plate?: string;
}

export interface MarchamoRecord {
  id: string;
  /** Año de vigencia del recibo, no necesariamente el año del pago. */
  coverageYear: number;
  date: string;
  cost: number;
  /** Lectura opcional del día del pago; puede aportar al plan. */
  km?: number;
  plate?: string;
}

export type LocalNotice = { date: Date; title: string; body: string };
