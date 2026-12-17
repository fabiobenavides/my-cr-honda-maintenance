import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getPlan } from '../data/faco-honda';
import { inspectionNotices, sortInspections } from '../lib/inspections';
import { scheduleNextServiceReminder } from '../lib/notifications';
import { applyTimeLimits, timeReminders, upcomingServices } from '../lib/schedule';
import { deleteRemovedPhotos, deleteServicePhoto } from '../lib/photos';
import { sortRepairs } from '../lib/repairs';
import { createServiceHistoryWriter, type ServiceUpdate } from '../lib/service-history';
import { loadHistory, loadInspections, loadRepairs, loadVehicle, saveHistory, saveInspections, saveRepairs, saveVehicle } from '../lib/storage';
import type { InspectionRecord, RepairRecord, ServiceRecord, Vehicle } from '../types';

type AppContextValue = {
  ready: boolean;
  inspections: InspectionRecord[] | null;
  addInspection: (record: InspectionRecord) => Promise<void>;
  vehicle: Vehicle | null;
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
        const [storedVehicle, storedHistory, storedRepairs, storedInspections] = await Promise.all([
          loadVehicle(),
          loadHistory(),
          loadRepairs(),
          loadInspections().then(sortInspections).catch(() => null),
        ]);
        if (cancelled) return;
        setVehicle(storedVehicle);
        inspectionRecords.current = storedInspections;
        setInspections(storedInspections);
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

  const refreshReminder = useCallback(async (nextVehicle: Vehicle | null, nextHistory: ServiceRecord[], nextInspections: InspectionRecord[] | null) => {
    if (!nextVehicle) {
      await scheduleNextServiceReminder(undefined);
      return;
    }
    const plan = getPlan(nextVehicle.brand, nextVehicle.dealerId);
    const byKm = upcomingServices(nextVehicle.currentKm, {
      count: 12,
      completedKms: nextHistory.map((record) => record.km),
      kmPerMonth: nextVehicle.avgKmPerMonth,
      plan,
    });
    const reminders = timeReminders(nextVehicle, nextHistory, { upcoming: byKm, plan });
    const next = applyTimeLimits(byKm, reminders, plan, nextVehicle)[0];
    const notices = nextInspections == null ? [] : inspectionNotices(nextVehicle, nextInspections, new Date());
    await scheduleNextServiceReminder(next, reminders, notices);
  }, []);

  useEffect(() => {
    if (!ready) return;
    reminderWrites.current = reminderWrites.current
      .then(() => refreshReminder(vehicle, history, inspections))
      .catch(() => {
        // Las notificaciones pueden fallar en web o si el usuario deniega el permiso.
      });
  }, [ready, vehicle, history, inspections, refreshReminder]);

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

  const saveVehicleData = useCallback(async (next: Vehicle) => {
    await saveVehicle(next);
    setVehicle(next);
  }, []);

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

  const value = useMemo(
    () => ({
      ready,
      inspections,
      addInspection,
      vehicle,
      history,
      repairs,
      saveVehicleData,
      addService,
      updateService,
      deleteService,
      addRepair,
      deleteRepair,
    }),
    [ready, vehicle, history, repairs, inspections, addInspection, saveVehicleData, addService, updateService, deleteService, addRepair, deleteRepair],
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
