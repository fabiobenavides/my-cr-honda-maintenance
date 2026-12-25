export type RootStackParamList = {
  Registrar: { edit?: boolean } | undefined;
  Main: undefined;
  Respaldo: undefined;
  Inspeccion: undefined;
  Marchamo: undefined;
  Detalle: {
    km: number;
    code: string;
    includesRadiator: boolean;
    estimatedDate?: string | null;
  };
  RegistrarServicio: {
    serviceId?: string;
    prefillKm?: number;
    prefillCode?: string;
    includesRadiator?: boolean;
  } | undefined;
  RegistrarArreglo: undefined;
};

export type MainTabParamList = {
  Plan: undefined;
  Historial: undefined;
};
