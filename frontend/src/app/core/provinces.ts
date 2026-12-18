import { TownSummary } from '../api/models';

export type Province = TownSummary['province'];

/** The three provinces, in the order they are listed. */
export const PROVINCES: readonly Province[] = ['ARABA', 'BIZKAIA', 'GIPUZKOA'];

/** A province's name in page URLs, as the API writes it: its official name, as a town's is. */
export const PROVINCE_SLUGS: Record<Province, string> = {
  ARABA: 'araba-alava',
  BIZKAIA: 'bizkaia',
  GIPUZKOA: 'gipuzkoa',
};

/** A province's name in the language of the page. */
export function provinceName(province: TownSummary['province']): string {
  switch (province) {
    case 'ARABA':
      return $localize`:@@province.araba:Álava`;
    case 'BIZKAIA':
      return $localize`:@@province.bizkaia:Bizkaia`;
    case 'GIPUZKOA':
      return $localize`:@@province.gipuzkoa:Gipuzkoa`;
  }
}
