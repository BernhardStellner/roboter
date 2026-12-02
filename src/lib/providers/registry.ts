import "server-only";
import { BevAlsDtmProvider } from "./bev-elevation";
import { BevDkmWmsParcelProvider } from "./bev-parcels";
import { BevDkmLandUseProvider } from "./bev-landuse";
import { PhotonGeocodingProvider } from "./geocoding";
import { OsrmRoutingProvider } from "./routing";

/**
 * Zentrale Auswahl der aktiven Provider. URLs kommen aus Umgebungsvariablen
 * (später zusätzlich aus der Tabelle settings, Bereich "Geodatenprovider").
 */
const env = (k: string, d: string) => process.env[k] || d;

let _parcel: BevDkmWmsParcelProvider | undefined;
let _elev: BevAlsDtmProvider | undefined;
let _surface: BevAlsDtmProvider | undefined;
const alsBase = () => env("BEV_ALS_BASE_URL", "https://data.bev.gv.at/download/ALS");
const alsStichtag = () => env("BEV_ALS_STICHTAG", env("BEV_ALS_DTM_STICHTAG", "20250915"));
let _route: OsrmRoutingProvider | undefined;
let _geo: PhotonGeocodingProvider | undefined;
let _landuse: BevDkmLandUseProvider | undefined;

export const providers = {
  parcels: () => (_parcel ??= new BevDkmWmsParcelProvider(env("BEV_KATASTER_WMS_URL", "https://data.bev.gv.at/geoserver/BEVdataKAT/wms"))),
  elevation: () =>
    (_elev ??= new BevAlsDtmProvider({ baseUrl: alsBase(), stichtag: alsStichtag(), model: "DTM" })),
  surface: () => (_surface ??= new BevAlsDtmProvider({ baseUrl: alsBase(), stichtag: alsStichtag(), model: "DSM" })),
  landUse: () => (_landuse ??= new BevDkmLandUseProvider(env("BEV_KATASTER_WMS_URL", "https://data.bev.gv.at/geoserver/BEVdataKAT/wms"))),
  routing: () => (_route ??= new OsrmRoutingProvider(env("ROUTING_BASE_URL", "https://router.project-osrm.org"))),
  geocoding: () => (_geo ??= new PhotonGeocodingProvider(env("GEOCODING_BASE_URL", "https://photon.komoot.io"))),
};
