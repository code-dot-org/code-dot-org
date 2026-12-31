import {SessionInfo} from '../workshops/types';

// Pd::Workshop#summarize_for_regional_workshop_page, plus national.
export interface CatalogWorkshop {
  id: number;
  course: string;
  subject: string | null;
  name: string | null;
  capacity: number;
  num_enrollments: number;
  grade_levels: string[] | null;
  sessions: SessionInfo[] | null;
  format: string;
  location_name: string | null;
  fee: string | null;
  has_prereq: boolean;
  national: boolean;
}

export interface WorkshopCatalogDataResponse {
  regional_partner: {name: string | null; additional_info: string | null};
  workshops: CatalogWorkshop[];
}
