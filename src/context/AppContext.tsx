import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getPlan } from '../data/faco-honda';
import { type CarBackup } from '../lib/backup-model';
import { readPortablePhoto, writePortablePhoto } from '../lib/backup-files';
import { makePortableBackup, restorePortableBackup } from '../lib/backup-transfer';
import { inspectionNotices, sortInspections, updateInspectionValidity } from '../lib/inspections';
import { marchamoNotices, saveMarchamoInList } from '../lib/marchamo';
import { scheduleNextServiceReminder } from '../lib/notifications';
import { withDocumentMileage } from '../lib/document-mileage';
import { InvalidOdometerReading, registerOdometerReading } from '../lib/odometer';
import { vehicleSchedule } from '../lib/schedule';
import { deletePhoto, deleteRemovedPhotos, deleteServicePhoto } from '../lib/photos';
import { sortRepairs } from '../lib/repairs';
import { createServiceHistoryWriter, type ServiceUpdate } from '../lib/service-history';
import { loadBackupData, loadHistory, loadInspections, loadMarchamos, loadRepairs, loadVehicle, saveBackupData, saveHistory, saveInspections, saveMarchamos, saveRepairs, saveVehicle } from '../lib/storage';
import type { InspectionRecord, MarchamoRecord, RepairRecord, ServiceRecord, Vehicle } from '../types';

type AppContextValue = {
  ready: boolean;
  exportBackup: (includePhotos?: boolean) => Promise<string>;
  restoreBackup: (backup: CarBackup, confirmed: boolean) => Promise<boolean>;
  inspections: InspectionRecord[] | null;
  marchamos: MarchamoRecord[] | null;
  saveMarchamo: (record: MarchamoRecord) => Promise<void>;
  addInspection: (record: InspectionRecord) => Promise<void>;
  editInspectionValidity: (id: string, value: string) => Promise<void>;
  vehicle: Vehicle | null;
  /** Copia de lectura para el Plan: incluye documentos sin modificar el vehículo persistido. */
  mileageVehicle: Vehicle | null;
  addOdometerReading: (km: number) => Promise<void>;
  history: ServiceRecord[];
  /** Arreglos independientes. No entran en el cálculo del plan. */
  repairs: RepairRecord[];
  saveVehicleData: (vehicle: Vehicle) => Promise<void>;
  addService: (record: ServiceRecord) => Promise<void>;
  updateService: (id: string, update: ServiceUpdate) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  addRepair: (record: RepairRecord) => Promise<void>;
  deleteRepair: (id: string) => Promise<void>;
};

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [inspections, setInspections] = useState<InspectionRecord[] | null>(null);
  const inspectionRecords = useRef<InspectionRecord[] | null>(null);
  const inspectionWrites = useRef<Promise<void>>(Promise.resolve());
  const [marchamos, setMarchamos] = useState<MarchamoRecord[] | null>(null);
  const marchamoRecords = useRef<MarchamoRecord[] | null>(null);
  const marchamoWrites = useRef<Promise<void>>(Promise.resolve());
  const reminderWrites = useRef<Promise<void>>(Promise.resolve());
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [history, setHistory] = useState<ServiceRecord[]>([]);
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [serviceHistory] = useState(() =>
    createServiceHistoryWriter(saveHistory, setHistory, deleteServicePhoto),
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [storedVehicle, storedHistory, storedRepairs, storedInspections, storedMarchamos] = await Promise.all([
          loadVehicle(),
          loadHistory(),
          loadRepairs(),
          loadInspections().then(sortInspections).catch(() => null),
          loadMarchamos().catch(() => null),
        ]);
        if (cancelled) return;
        setVehicle(storedVehicle);
        inspectionRecords.current = storedInspections;
        setInspections(storedInspections);
        marchamoRecords.current = storedMarchamos;
        setMarchamos(storedMarchamos);
        serviceHistory.initialize(storedHistory);
        setRepairs(sortRepairs(storedRepairs));
      } catch {
        if (cancelled) return;
        setVehicle(null);
        serviceHistory.initialize([]);
        setRepairs([]);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serviceHistory]);

  const refreshReminder = useCallback(async (nextVehicle: Vehicle | null, nextHistory: ServiceRecord[], nextInspections: InspectionRecord[] | null, nextMarchamos: MarchamoRecord[] | null) => {
    if (!nextVehicle) {
      await scheduleNextServiceReminder(undefined);
      return;
    }
    const plan = getPlan(nextVehicle.brand, nextVehicle.dealerId);
    const { upcoming, reminders } = vehicleSchedule(nextVehicle, nextHistory, plan);
    const now = new Date();
    const notices = [
      ...(nextInspections == null ? [] : inspectionNotices(nextVehicle, nextInspections, now)),
      ...(nextMarchamos == null ? [] : marchamoNotices(nextMarchamos, now, nextVehicle.plate)),
    ];
    await scheduleNextServiceReminder(upcoming[0], reminders, notices);
  }, []);

  const mileageVehicle = useMemo(
    () => vehicle ? withDocumentMileage(vehicle, inspections ?? [], marchamos ?? []) : null,
    [vehicle, inspections, marchamos],
  );

  useEffect(() => {
    if (!ready) return;
    reminderWrites.current = reminderWrites.current
      .then(() => refreshReminder(mileageVehicle, history, inspections, marchamos))
      .catch(() => {
        // Las notificaciones pueden fallar en web o si el usuario deniega el permiso.
      });
  }, [ready, mileageVehicle, history, inspections, marchamos, refreshReminder]);

  const addInspection = useCallback((record: InspectionRecord) => {
    const saved = inspectionWrites.current.then(async () => {
      const current = inspectionRecords.current;
      if (!current) throw new Error('No pudimos abrir el historial.');
      const next = sortInspections([record, ...current]);
      await saveInspections(next);
      inspectionRecords.current = next;
      setInspections(next);
    });
    inspectionWrites.current = saved.catch(() => {});
    return saved;
  }, []);

  const editInspectionValidity = useCallback((id: string, value: string) => {
    const saved = inspectionWrites.current.then(async () => {
      const current = inspectionRecords.current;
      if (!current) throw new Error('No pudimos abrir el historial.');
      const next = updateInspectionValidity(current, id, value);
      await saveInspections(next);
      inspectionRecords.current = next;
      setInspections(next);
    });
    inspectionWrites.current = saved.catch(() => {});
    return saved;
  }, []);

  const saveMarchamo = useCallback((record: MarchamoRecord) => {
    const saved = marchamoWrites.current.then(async () => {
      const current = marchamoRecords.current;
      if (!current) throw new Error('No pudimos abrir el historial de marchamos.');
      const next = saveMarchamoInList(current, record);
      await saveMarchamos(next);
      marchamoRecords.current = next;
      setMarchamos(next);
    });
    marchamoWrites.current = saved.catch(() => {});
    return saved;
  }, []);

  const saveVehicleData = useCallback(async (next: Vehicle) => {
    await saveVehicle(next);
    setVehicle(next);
  }, []);

  const addOdometerReading = useCallback(async (km: number) => {
    if (!vehicle) throw new Error('Registrá el vehículo primero.');
    const latestDocument = mileageVehicle?.odometer?.readings.findLast((item) => item.source != null);
    if (latestDocument && km < latestDocument.km) {
      throw new InvalidOdometerReading('La lectura no puede ser menor a la última que anotaste en inspección o marchamo.');
    }
    await saveVehicleData(registerOdometerReading(vehicle, km, new Date()));
  }, [vehicle, mileageVehicle, saveVehicleData]);

  const { add: addService, update: updateService, remove: deleteService } = serviceHistory;

  const addRepair = useCallback(async (record: RepairRecord) => {
    setRepairs((current) => {
      const next = sortRepairs([record, ...current]);
      void saveRepairs(next);
      return next;
    });
  }, []);

  const deleteRepair = useCallback(async (id: string) => {
    setRepairs((current) => {
      const record = current.find((item) => item.id === id);
      if (record?.photoUris?.length) {
        void deleteRemovedPhotos(record.photoUris, undefined, 'service');
      }
      const next = current.filter((item) => item.id !== id);
      void saveRepairs(next);
      return next;
    });
  }, []);

  const exportBackup = useCallback(async (includePhotos = true) => {
    await Promise.all([inspectionWrites.current, marchamoWrites.current, serviceHistory.flush()]);
    const data = await loadBackupData();
    return makePortableBackup(data, readPortablePhoto, new Date(), includePhotos);
  }, [serviceHistory]);

  const restoreBackup = useCallback(async (backup: CarBackup, confirmed: boolean) => {
    if (!confirmed) return false;
    await Promise.all([inspectionWrites.current, marchamoWrites.current, serviceHistory.flush()]);
    const restored = await restorePortableBackup(backup, confirmed, writePortablePhoto, deletePhoto, saveBackupData);
    if (!restored) return false;
    // Only publish state after all files and the atomic storage snapshot exist.
    const nextInspections = sortInspections(restored.inspections);
    inspectionRecords.current = nextInspections;
    marchamoRecords.current = restored.marchamos;
    setVehicle(restored.vehicle);
    setInspections(nextInspections);
    setMarchamos(restored.marchamos);
    setRepairs(sortRepairs(restored.repairs));
    serviceHistory.initialize(restored.history);
    return true; // refreshReminder effect uses restored data.
  }, [serviceHistory]);

  const value = useMemo(
    () => ({
      ready,
      exportBackup,
      restoreBackup,
      inspections,
      addInspection,
      editInspectionValidity,
      marchamos,
      saveMarchamo,
      vehicle,
      mileageVehicle,
      addOdometerReading,
      history,
      repairs,
      saveVehicleData,
      addService,
      updateService,
      deleteService,
      addRepair,
      deleteRepair,
    }),
    [ready, exportBackup, restoreBackup, vehicle, mileageVehicle, addOdometerReading, history, repairs, inspections, addInspection, editInspectionValidity, marchamos, saveMarchamo, saveVehicleData, addService, updateService, deleteService, addRepair, deleteRepair],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('useApp debe usarse dentro de AppProvider');
  }
  return value;
}
