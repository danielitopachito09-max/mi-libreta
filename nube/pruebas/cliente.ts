import config from "../servicio.json";
(config as {url:string|null}).url="https://copia-cambios-daniel.prueba.workers.dev";
export const cloud=()=>import("../../fuente/lib/cloud-backup");
export * from "../../fuente/lib/vault";
export * from "../../fuente/lib/ledger";
