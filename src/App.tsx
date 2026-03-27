import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  FileUp, 
  Activity, 
  Users, 
  Bell, 
  FileText, 
  Settings, 
  ChevronRight,
  Info,
  Menu,
  X,
  TrendingUp,
  AlertTriangle,
  Calendar,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  BarChart, Bar, PieChart, Pie, Cell, Legend 
} from 'recharts';
import { GoogleGenAI } from "@google/genai";
import { MOCK_ATTESTATIONS, MOCK_ALERTS, MOCK_ACTIONS, MOCK_CIDS, MOCK_COMPANY } from './mockData';
import { CompanyData } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const InfoIcon = ({ text }: { text: string }) => (
  <div className="group relative inline-block ml-1 align-middle">
    <Info className="w-4 h-4 text-slate-400 cursor-help hover:text-benesse-green transition-colors" />
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-2 bg-slate-800 text-white text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
      {text}
      <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-slate-800" />
    </div>
  </div>
);

const Card = ({ title, value, trend, icon: Icon, info }: any) => (
  <motion.div 
    whileHover={{ y: -4 }}
    className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow"
  >
    <div className="flex justify-between items-start mb-4">
      <div className="p-2 bg-slate-50 rounded-lg">
        <Icon className="w-6 h-6 text-benesse-green" />
      </div>
      {info && <InfoIcon text={info} />}
    </div>
    <h3 className="text-slate-500 text-sm font-medium mb-1">{title}</h3>
    <div className="flex items-baseline gap-2">
      <span className="text-2xl font-bold text-slate-900">{value}</span>
      {trend && (
        <span className={cn(
          "text-xs font-medium px-2 py-0.5 rounded-full",
          trend > 0 ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"
        )}>
          {trend > 0 ? '+' : ''}{trend}%
        </span>
      )}
    </div>
  </motion.div>
);

// --- Pages ---

const Dashboard = () => {
  const data = [
    { name: 'Jan', attestations: 45, lostDays: 120 },
    { name: 'Feb', attestations: 52, lostDays: 145 },
    { name: 'Mar', attestations: 38, lostDays: 95 },
    { name: 'Apr', attestations: 42, lostDays: 110 },
  ];

  const pieData = [
    { name: 'Lombalgia', value: 40 },
    { name: 'Ansiedade', value: 25 },
    { name: 'ATM', value: 15 },
    { name: 'Outros', value: 20 },
  ];

  const COLORS = ['#8CC63F', '#2E3192', '#F59E0B', '#64748B'];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card 
          title="Total de Atestados" 
          value="177" 
          trend={12} 
          icon={Activity} 
          info="Total acumulado de registros de atestados no período selecionado." 
        />
        <Card 
          title="Dias Perdidos" 
          value="470" 
          trend={8} 
          icon={Calendar} 
          info="Soma total de dias de afastamento registrados." 
        />
        <Card 
          title="Adesão às Ações" 
          value="84%" 
          trend={-5} 
          icon={Users} 
          info="Percentual de colaboradores que participaram das ações preventivas." 
        />
        <Card 
          title="Alertas Ativos" 
          value="3" 
          icon={AlertTriangle} 
          info="Notificações críticas que requerem atenção imediata." 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-slate-800">Tendência de Absenteísmo</h3>
            <InfoIcon text="Evolução mensal de atestados e dias perdidos." />
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Line type="monotone" dataKey="attestations" stroke="#8CC63F" strokeWidth={3} dot={{ r: 4, fill: '#8CC63F' }} />
                <Line type="monotone" dataKey="lostDays" stroke="#2E3192" strokeWidth={3} dot={{ r: 4, fill: '#2E3192' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-slate-800">Distribuição por CID</h3>
            <InfoIcon text="Principais causas de afastamento categorizadas por CID." />
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

const ImportData = () => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      alert(`Arquivo "${file.name}" selecionado com sucesso! (Simulação de processamento)`);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div 
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); alert('Arquivo solto com sucesso!'); }}
        className={cn(
          "bg-white p-8 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center space-y-4 transition-colors cursor-pointer",
          isDragging ? "border-benesse-green bg-emerald-50" : "border-slate-200 hover:border-benesse-green"
        )}
        onClick={() => fileInputRef.current?.click()}
      >
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          onChange={handleFileSelect}
          accept=".csv,.xlsx,.xls"
        />
        <div className="p-4 bg-emerald-50 rounded-full">
          <FileUp className="w-10 h-10 text-benesse-green" />
        </div>
        <div className="text-center">
          <h3 className="text-lg font-bold text-slate-800">Upload de Planilha de Atestados</h3>
          <p className="text-slate-500 text-sm">Arraste seu arquivo .csv ou .xlsx aqui ou clique para selecionar</p>
        </div>
        <button 
          onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
          className="px-6 py-2 bg-benesse-green text-white rounded-lg font-medium hover:bg-opacity-90 transition-all"
        >
          Selecionar Arquivo
        </button>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
        <div className="flex items-center gap-2 mb-4">
          <h3 className="font-bold text-slate-800">Instruções de Importação</h3>
          <InfoIcon text="Siga estas diretrizes para garantir que os dados sejam processados corretamente." />
        </div>
        <ul className="space-y-3 text-sm text-slate-600">
          <li className="flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-benesse-green mt-1.5 shrink-0" />
            <span>Não inclua nomes ou CPFs. Use identificadores anonimizados para cada colaborador.</span>
          </li>
          <li className="flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-benesse-green mt-1.5 shrink-0" />
            <span>Colunas obrigatórias: ID Colaborador, Código CID, Data Início, Data Fim, Unidade, Setor.</span>
          </li>
          <li className="flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-benesse-green mt-1.5 shrink-0" />
            <span>O sistema validará automaticamente os CIDs médicos vs administrativos.</span>
          </li>
        </ul>
      </div>
    </div>
  );
};

const CIDAnalysis = () => {
  // Helper to get category
  const getCategory = (code: string) => {
    const cid = MOCK_CIDS.find(c => c.code === code);
    return cid?.category || 'Medical';
  };

  // Data processing for charts
  const medicalAttestations = MOCK_ATTESTATIONS.filter(a => getCategory(a.cidCode) === 'Medical');
  const adminAttestations = MOCK_ATTESTATIONS.filter(a => getCategory(a.cidCode) === 'Administrative');

  const cidCounts = medicalAttestations.reduce((acc: any, curr) => {
    acc[curr.cidCode] = (acc[curr.cidCode] || 0) + 1;
    return acc;
  }, {});

  const adminCounts = adminAttestations.reduce((acc: any, curr) => {
    const cid = MOCK_CIDS.find(c => c.code === curr.cidCode);
    const label = cid?.description || curr.cidCode;
    acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});

  const barData = Object.entries(cidCounts).map(([name, value]) => ({ name, value }));
  const adminBarData = Object.entries(adminCounts).map(([name, value]) => ({ name, value }));

  const trendData = [
    { month: 'Jan', M545: 2, F41: 1, K076: 0 },
    { month: 'Feb', M545: 2, F41: 1, K076: 1 },
    { month: 'Mar', M545: 3, F41: 1, K076: 1 },
  ];

  // Recurrence Analysis (Medical only)
  const recurrenceMap = medicalAttestations.reduce((acc: any, curr) => {
    const key = `${curr.employeeId}-${curr.cidCode}`;
    if (!acc[key]) {
      acc[key] = { 
        employeeId: curr.employeeId, 
        cidCode: curr.cidCode, 
        count: 0, 
        totalDays: 0,
        branch: curr.branch,
        sector: curr.sector
      };
    }
    acc[key].count += 1;
    acc[key].totalDays += curr.daysLost;
    return acc;
  }, {});

  const recurringCases = Object.values(recurrenceMap)
    .filter((caseItem: any) => caseItem.count > 1)
    .sort((a: any, b: any) => b.count - a.count);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 card-shadow flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Filtros:</span>
        </div>
        <select className="bg-slate-50 border-none rounded-lg text-sm px-3 py-2 text-slate-600 focus:ring-2 focus:ring-benesse-green outline-none">
          <option>Todas as Filiais</option>
          <option>Matriz</option>
          <option>Filial Sul</option>
          <option>Filial Norte</option>
        </select>
        <select className="bg-slate-50 border-none rounded-lg text-sm px-3 py-2 text-slate-600 focus:ring-2 focus:ring-benesse-green outline-none">
          <option>Todos os Setores</option>
          <option>Operacional</option>
          <option>Administrativo</option>
          <option>Logística</option>
        </select>
        <div className="flex items-center gap-2 ml-auto">
          <button className="text-xs font-bold text-benesse-blue hover:underline">Limpar Filtros</button>
        </div>
      </div>

      {/* Summary Cards for Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border-l-4 border-benesse-green card-shadow">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-sm font-bold text-slate-500 uppercase tracking-tight">CIDs Médicos Válidos</h4>
            <Activity className="w-5 h-5 text-benesse-green" />
          </div>
          <p className="text-3xl font-bold text-slate-900">{medicalAttestations.length}</p>
          <p className="text-xs text-slate-400 mt-1">Registros clínicos com diagnóstico definido.</p>
        </div>
        <div className="bg-white p-6 rounded-2xl border-l-4 border-slate-400 card-shadow">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-sm font-bold text-slate-500 uppercase tracking-tight">Registros Administrativos</h4>
            <FileText className="w-5 h-5 text-slate-400" />
          </div>
          <p className="text-3xl font-bold text-slate-900">{adminAttestations.length}</p>
          <p className="text-xs text-slate-400 mt-1">Acompanhante, odontológico, fisioterapia, etc.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CID Distribution */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-slate-800">Volume por Código CID (Médico)</h3>
            <InfoIcon text="Frequência absoluta de cada código CID clínico registrado." />
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} width={80} />
                <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                <Bar dataKey="value" fill="#8CC63F" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Admin Breakdown */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-slate-800">Distribuição Administrativa</h3>
            <InfoIcon text="Detalhamento de registros que não são CIDs médicos clínicos." />
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={adminBarData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 11}} width={100} />
                <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                <Bar dataKey="value" fill="#64748b" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Trend Analysis */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-slate-800">Evolução dos CIDs Prioritários</h3>
          <InfoIcon text="Acompanhamento mensal da incidência dos CIDs foco do piloto." />
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
              <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
              <Legend iconType="circle" />
              <Line name="Lombalgia (M54.5)" type="monotone" dataKey="M545" stroke="#8CC63F" strokeWidth={3} dot={{ r: 4 }} />
              <Line name="Ansiedade (F41)" type="monotone" dataKey="F41" stroke="#2E3192" strokeWidth={3} dot={{ r: 4 }} />
              <Line name="ATM (K07.6)" type="monotone" dataKey="K076" stroke="#F59E0B" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recurrence Table */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="font-bold text-slate-800">Análise de Recorrência (CIDs Médicos)</h3>
            <p className="text-xs text-slate-500 mt-1">Colaboradores com mais de um afastamento pelo mesmo CID clínico.</p>
          </div>
          <InfoIcon text="Identifica padrões de repetição clínica para intervenção focada." />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-slate-400 border-b border-slate-100">
                <th className="pb-3 font-medium">ID Colaborador</th>
                <th className="pb-3 font-medium">Código CID</th>
                <th className="pb-3 font-medium">Ocorrências</th>
                <th className="pb-3 font-medium">Total Dias</th>
                <th className="pb-3 font-medium">Unidade/Setor</th>
                <th className="pb-3 font-medium">Ação Sugerida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {recurringCases.map((item: any, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
                  <td className="py-4 font-mono text-xs text-slate-600">{item.employeeId}</td>
                  <td className="py-4 font-bold text-benesse-blue">{item.cidCode}</td>
                  <td className="py-4">
                    <span className="px-2 py-1 bg-red-50 text-red-600 rounded-lg font-bold">
                      {item.count}x
                    </span>
                  </td>
                  <td className="py-4 text-slate-600">{item.totalDays} dias</td>
                  <td className="py-4 text-xs text-slate-500">
                    {item.branch} <br/>
                    <span className="text-[10px] uppercase">{item.sector}</span>
                  </td>
                  <td className="py-4">
                    <button className="text-xs font-bold text-benesse-green hover:underline flex items-center gap-1">
                      Ver Plano <ChevronRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sector Trend for Top 3 CIDs */}
      <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="font-bold text-slate-800">Tendência Setorial (Top 3 CIDs)</h3>
            <p className="text-xs text-slate-500 mt-1">Evolução mensal dos 3 CIDs mais frequentes agrupada por setor.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-[10px] text-slate-400 uppercase font-bold mr-4">
              <div className="w-2 h-2 rounded-full bg-benesse-green" /> M54.5
              <div className="w-2 h-2 rounded-full bg-benesse-blue ml-2" /> F41
              <div className="w-2 h-2 rounded-full bg-amber-500 ml-2" /> K07.6
            </div>
            <InfoIcon text="Mostra como os CIDs de maior impacto (Lombalgia, Ansiedade e ATM) estão se comportando em cada setor da empresa ao longo do tempo." />
          </div>
        </div>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={[
              { month: 'Jan', Operacional: 2, Administrativo: 1, Logística: 0, Vendas: 0 },
              { month: 'Feb', Operacional: 1, Administrativo: 1, Logística: 1, Vendas: 1 },
              { month: 'Mar', Operacional: 2, Administrativo: 1, Logística: 0, Vendas: 1 },
            ]}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
              <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
              <Legend iconType="circle" />
              <Line name="Operacional" type="monotone" dataKey="Operacional" stroke="#8CC63F" strokeWidth={3} dot={{ r: 4 }} />
              <Line name="Administrativo" type="monotone" dataKey="Administrativo" stroke="#2E3192" strokeWidth={3} dot={{ r: 4 }} />
              <Line name="Logística" type="monotone" dataKey="Logística" stroke="#F59E0B" strokeWidth={3} dot={{ r: 4 }} />
              <Line name="Vendas" type="monotone" dataKey="Vendas" stroke="#64748B" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

const CompanySettings = ({ companyData, setCompanyData }: { companyData: CompanyData, setCompanyData: (data: CompanyData) => void }) => {
  const [formData, setFormData] = useState(companyData);

  const handleSave = () => {
    setCompanyData(formData);
    alert('Dados da empresa salvos com sucesso!');
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto bg-white p-8 rounded-2xl border border-slate-100 shadow-sm">
      <div className="flex items-center space-x-3 mb-8">
        <div className="p-3 bg-emerald-50 rounded-xl">
          <Settings className="w-6 h-6 text-benesse-green" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800">Configurações da Empresa</h2>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 flex items-center">
              Nome da Empresa
              <InfoIcon text="Nome que aparecerá nos relatórios personalizados." />
            </label>
            <input 
              type="text" 
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-benesse-green/20 focus:border-benesse-green"
              placeholder="Ex: Benesse Gestão Esportiva"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">CNPJ</label>
              <input 
                type="text" 
                value={formData.cnpj}
                onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-benesse-green/20 focus:border-benesse-green"
                placeholder="00.000.000/0000-00"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Segmento</label>
              <input 
                type="text" 
                value={formData.segment}
                onChange={(e) => setFormData({ ...formData, segment: e.target.value })}
                className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-benesse-green/20 focus:border-benesse-green"
                placeholder="Ex: Indústria"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Total de Colaboradores</label>
            <input 
              type="number" 
              value={formData.totalEmployees}
              onChange={(e) => setFormData({ ...formData, totalEmployees: parseInt(e.target.value) || 0 })}
              className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-benesse-green/20 focus:border-benesse-green"
            />
          </div>
        </div>

        <div className="pt-6 border-t border-slate-100">
          <button 
            onClick={handleSave}
            className="w-full py-3 bg-benesse-green text-white rounded-xl font-bold hover:bg-opacity-90 transition-all shadow-lg shadow-emerald-100"
          >
            Salvar Alterações
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const AIReports = ({ companyData, apiKey, setApiKey }: { companyData: CompanyData, apiKey: string, setApiKey: (key: string) => void }) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const validateApiKey = (key: string) => {
    if (!key) return "A chave de API é obrigatória.";
    if (key.length < 30) return "A chave de API deve ter pelo menos 30 caracteres.";
    if (!key.startsWith("AIza")) return "Formato de chave inválido. Chaves do Google Cloud geralmente começam com 'AIza'.";
    return null;
  };

  const generateReport = async () => {
    const error = validateApiKey(apiKey);
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);

    setIsAnalyzing(true);
    try {
      const genAI = new GoogleGenAI({ apiKey });
      
      const prompt = `
        Atue como um consultor de saúde ocupacional da Benesse Gestão Esportiva.
        Gere um relatório executivo para a empresa: ${companyData.name}.
        
        Dados de Incidência CID:
        - Lombalgia (M54.5): 15 casos
        - Transtornos Ansiosos (F41): 12 casos
        - Dores Articulares (K07.6): 8 casos
        
        Ações Preventivas Realizadas:
        - Ginástica Laboral: 85% de adesão
        - Quick Massage: 92% de adesão
        - Blitz Postural: Realizada no setor de Produção
        
        Com base nesses dados, forneça:
        1. Um resumo executivo das principais tendências.
        2. Recomendações de ações preventivas específicas da Benesse (ex: intensificar ginástica laboral para lombalgia).
        3. Destaque de riscos potenciais.
        
        Mantenha o tom profissional e focado em resultados preventivos.
        O relatório deve ser personalizado para a empresa ${companyData.name}.
      `;

      const result = await genAI.models.generateContent({
        model: "gemini-1.5-flash",
        contents: prompt
      });
      setReport(result.text);
    } catch (error) {
      console.error('Erro na análise IA:', error);
      alert('Erro ao gerar relatório. Verifique sua chave de API.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-50 rounded-xl">
              <Sparkles className="w-6 h-6 text-benesse-green" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Relatórios Inteligentes (IA)</h2>
              <p className="text-slate-500 text-sm">Análise preditiva e recomendações personalizadas para {companyData.name}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <InfoIcon text="Powered by Gemini AI" />
          </div>
        </div>

        <div className="mb-8 p-4 bg-slate-50 border border-slate-100 rounded-xl flex items-start space-x-3">
          <div className="p-2 bg-white rounded-lg shadow-sm">
            <Settings className="w-5 h-5 text-benesse-green" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-bold text-slate-800">Configuração da API</h4>
            <p className="text-xs text-slate-500 mt-1 mb-3">
              Insira sua chave de API do Google Gemini para habilitar as análises inteligentes.
            </p>
            <div className="space-y-1">
              <input 
                type="password" 
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className={cn(
                  "w-full max-w-md px-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 transition-all",
                  validationError 
                    ? "border-red-300 focus:ring-red-500/20 focus:border-red-500" 
                    : "border-slate-200 focus:ring-benesse-green/20 focus:border-benesse-green"
                )}
                placeholder="AIza..."
              />
              {validationError && (
                <p className="text-[10px] font-medium text-red-500 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {validationError}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center py-12 border-2 border-dashed border-slate-100 rounded-2xl bg-slate-50/50">
          <div className="p-4 bg-white rounded-full shadow-sm mb-4">
            <Activity className="w-8 h-8 text-benesse-green" />
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-2">Gerar Relatório de Tendências Mensal</h3>
          <p className="text-slate-500 text-sm text-center max-w-md mb-8">
            Nossa IA analisará todos os dados de CID, absenteísmo e ações preventivas do último mês para criar um relatório estratégico completo.
          </p>
          <button 
            onClick={generateReport}
            disabled={isAnalyzing}
            className={cn(
              "px-8 py-3 bg-benesse-green text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-100 flex items-center space-x-2",
              isAnalyzing ? "opacity-50 cursor-not-allowed" : "hover:scale-105"
            )}
          >
            {isAnalyzing ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Analisando Dados...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                <span>Gerar Análise Agora</span>
              </>
            )}
          </button>
        </div>
      </div>

      {report && (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-6 pb-6 border-b border-slate-100">
            <h3 className="text-xl font-bold text-slate-800">Relatório de Saúde Preventiva - {companyData.name}</h3>
            <button className="p-2 text-slate-400 hover:text-benesse-green transition-colors">
              <FileUp className="w-5 h-5" />
            </button>
          </div>
          <div className="prose prose-slate max-w-none">
            <div className="whitespace-pre-wrap text-slate-700 leading-relaxed">
              {report}
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-slate-100 flex justify-between items-center text-xs text-slate-400">
            <span>Gerado em: {new Date().toLocaleDateString()}</span>
            <span>Benesse Gestão Esportiva &copy; 2024</span>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};

// --- Main Layout ---

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [companyData, setCompanyData] = useState<CompanyData>(MOCK_COMPANY);
  const [apiKey, setApiKey] = useState(process.env.GEMINI_API_KEY || '');

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'import', label: 'Importação', icon: FileUp },
    { id: 'cid', label: 'Análise por CID', icon: Activity },
    { id: 'actions', label: 'Ações Preventivas', icon: ShieldCheck },
    { id: 'alerts', label: 'Alertas', icon: Bell },
    { id: 'reports', label: 'Relatórios IA', icon: Sparkles },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className={cn(
        "bg-white border-r border-slate-200 transition-all duration-300 flex flex-col",
        isSidebarOpen ? "w-64" : "w-20"
      )}>
        <div className="p-6 flex items-center gap-3">
          <div className="w-8 h-8 bg-benesse-green rounded-lg flex items-center justify-center shrink-0">
            <span className="text-white font-bold text-xl">B</span>
          </div>
          {isSidebarOpen && <span className="font-bold text-benesse-blue text-lg truncate">Benesse Health</span>}
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all group",
                activeTab === item.id 
                  ? "bg-emerald-50 text-benesse-green" 
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <item.icon className={cn("w-5 h-5 shrink-0", activeTab === item.id ? "text-benesse-green" : "group-hover:text-slate-900")} />
              {isSidebarOpen && <span className="font-medium text-sm">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="w-full flex items-center justify-center p-2 hover:bg-slate-50 rounded-lg transition-colors"
          >
            {isSidebarOpen ? <X className="w-5 h-5 text-slate-400" /> : <Menu className="w-5 h-5 text-slate-400" />}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-white border-bottom border-slate-200 px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-800">
              {menuItems.find(i => i.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-slate-500">Bem-vindo ao Monitor de Saúde Benesse</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative">
              <Bell className="w-5 h-5 text-slate-400 cursor-pointer hover:text-slate-600" />
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
            </div>
            <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
              <div className="w-8 h-8 bg-slate-200 rounded-full overflow-hidden">
                <img src="https://picsum.photos/seed/user/100/100" alt="User" referrerPolicy="no-referrer" />
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-bold text-slate-800">RH Corporativo</p>
                <p className="text-[10px] text-slate-500">Gestor de Saúde</p>
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'dashboard' && <Dashboard />}
              {activeTab === 'import' && <ImportData />}
              {activeTab === 'cid' && <CIDAnalysis />}
              {activeTab === 'reports' && <AIReports companyData={companyData} apiKey={apiKey} setApiKey={setApiKey} />}
              {activeTab === 'settings' && <CompanySettings companyData={companyData} setCompanyData={setCompanyData} />}
              {['actions', 'alerts'].includes(activeTab) && (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                  <Activity className="w-16 h-16 mb-4 opacity-20" />
                  <p>Módulo em desenvolvimento para o Piloto</p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
