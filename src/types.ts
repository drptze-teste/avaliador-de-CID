export interface Employee {
  id: string; // Anonymous ID
  branch: string;
  sector: string;
}

export interface CID {
  code: string;
  description: string;
  category: 'Medical' | 'Administrative';
}

export interface Attestation {
  id: string;
  employeeId: string;
  cidCode: string;
  startDate: string;
  endDate: string;
  daysLost: number;
  branch: string;
  sector: string;
}

export interface PreventiveAction {
  id: string;
  type: string;
  date: string;
  sector: string;
  participants: number;
  modality: 'Online' | 'Presencial';
}

export interface Alert {
  id: string;
  type: 'Incidence' | 'Recurrence' | 'Adherence';
  message: string;
  priority: 'High' | 'Medium' | 'Low';
  date: string;
  unit: string;
}

export interface CompanyData {
  name: string;
  cnpj: string;
  segment: string;
  totalEmployees: number;
}
