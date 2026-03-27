import { Attestation, CID, PreventiveAction, Alert, CompanyData } from './types';

export const MOCK_COMPANY: CompanyData = {
  name: 'Empresa Piloto S.A.',
  cnpj: '12.345.678/0001-90',
  segment: 'Indústria Metalúrgica',
  totalEmployees: 1200,
};

export const MOCK_CIDS: CID[] = [
  { code: 'M54.5', description: 'Lombalgia', category: 'Medical' },
  { code: 'F41', description: 'Transtornos Ansiosos', category: 'Medical' },
  { code: 'K07.6', description: 'Transtornos da ATM', category: 'Medical' },
  { code: 'ADM-ODONTO', description: 'Odontológico', category: 'Administrative' },
  { code: 'ADM-FISIO', description: 'Fisioterapia', category: 'Administrative' },
  { code: 'ADM-ACOMP', description: 'Acompanhante', category: 'Administrative' },
];

export const MOCK_ATTESTATIONS: Attestation[] = [
  // Jan 2025
  { id: '1', employeeId: 'EMP001', cidCode: 'M54.5', startDate: '2025-01-10', endDate: '2025-01-12', daysLost: 3, branch: 'Matriz', sector: 'Operacional' },
  { id: '2', employeeId: 'EMP002', cidCode: 'F41', startDate: '2025-01-15', endDate: '2025-01-20', daysLost: 6, branch: 'Filial Sul', sector: 'Administrativo' },
  { id: '3', employeeId: 'EMP005', cidCode: 'M54.5', startDate: '2025-01-22', endDate: '2025-01-23', daysLost: 2, branch: 'Matriz', sector: 'Operacional' },
  
  // Feb 2025
  { id: '4', employeeId: 'EMP001', cidCode: 'M54.5', startDate: '2025-02-05', endDate: '2025-02-07', daysLost: 3, branch: 'Matriz', sector: 'Operacional' },
  { id: '5', employeeId: 'EMP003', cidCode: 'M54.5', startDate: '2025-02-10', endDate: '2025-02-12', daysLost: 3, branch: 'Matriz', sector: 'Logística' },
  { id: '6', employeeId: 'EMP004', cidCode: 'K07.6', startDate: '2025-02-15', endDate: '2025-02-16', daysLost: 2, branch: 'Filial Norte', sector: 'Vendas' },
  { id: '7', employeeId: 'EMP002', cidCode: 'F41', startDate: '2025-02-18', endDate: '2025-02-22', daysLost: 5, branch: 'Filial Sul', sector: 'Administrativo' },

  // Mar 2025
  { id: '8', employeeId: 'EMP001', cidCode: 'M54.5', startDate: '2025-03-01', endDate: '2025-03-04', daysLost: 4, branch: 'Matriz', sector: 'Operacional' },
  { id: '9', employeeId: 'EMP006', cidCode: 'F41', startDate: '2025-03-05', endDate: '2025-03-10', daysLost: 6, branch: 'Matriz', sector: 'Administrativo' },
  { id: '10', employeeId: 'EMP004', cidCode: 'K07.6', startDate: '2025-03-12', endDate: '2025-03-13', daysLost: 2, branch: 'Filial Norte', sector: 'Vendas' },
  { id: '11', employeeId: 'EMP005', cidCode: 'M54.5', startDate: '2025-03-15', endDate: '2025-03-16', daysLost: 2, branch: 'Matriz', sector: 'Operacional' },
  
  // Administrative
  { id: '12', employeeId: 'EMP007', cidCode: 'ADM-ODONTO', startDate: '2025-03-18', endDate: '2025-03-18', daysLost: 1, branch: 'Matriz', sector: 'Administrativo' },
  { id: '13', employeeId: 'EMP008', cidCode: 'ADM-FISIO', startDate: '2025-03-20', endDate: '2025-03-20', daysLost: 1, branch: 'Filial Sul', sector: 'Operacional' },
  { id: '14', employeeId: 'EMP009', cidCode: 'ADM-ACOMP', startDate: '2025-03-22', endDate: '2025-03-22', daysLost: 1, branch: 'Matriz', sector: 'Logística' },
];

export const MOCK_ACTIONS: PreventiveAction[] = [
  { id: 'A1', type: 'Quick Massage', date: '2025-01-15', sector: 'Operacional', participants: 45, modality: 'Presencial' },
  { id: 'A2', type: 'Ginástica Laboral', date: '2025-01-20', sector: 'Administrativo', participants: 30, modality: 'Online' },
  { id: 'A3', type: 'Blitz Postural', date: '2025-02-10', sector: 'Logística', participants: 25, modality: 'Presencial' },
];

export const MOCK_ALERTS: Alert[] = [
  { id: 'AL1', type: 'Recurrence', message: 'Aumento de 20% em Lombalgia na Matriz/Operacional', priority: 'High', date: '2025-03-01', unit: 'Matriz' },
  { id: 'AL2', type: 'Adherence', message: 'Baixa adesão à Ginástica Laboral na Filial Norte', priority: 'Medium', date: '2025-03-05', unit: 'Filial Norte' },
];
