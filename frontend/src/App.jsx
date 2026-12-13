import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DriverOrderPage } from './pages/DriverOrderPage';
import { DriverRoutePage } from './pages/DriverRoutePage';
import { HomePage } from './pages/HomePage';
import { ImportPlanningPage } from './pages/ImportPlanningPage';
import { LoginPage } from './pages/LoginPage';
import { PlanningPage } from './pages/PlanningPage';
import { RouteAssignmentPage } from './pages/RouteAssignmentPage';
import { TrackingDetailPage } from './pages/TrackingDetailPage';
import { TrackingPage } from './pages/TrackingPage';
import { UsersPage } from './pages/UsersPage';
import { IndicatorsPage } from './pages/IndicatorsPage';
import { AuditPage } from './pages/AuditPage';
import './import-page.css';
import './planning-page.css';
import './route-selection.css';
import './route-assignment.css';
import './corporate-shell.css';
import './driver.css';
import './tracking.css';
import './users.css';
import './indicators.css';
import './audit.css';

export default function App(){return <Routes><Route path="/login" element={<LoginPage/>}/><Route element={<ProtectedRoute/>}><Route element={<AppLayout/>}><Route path="/inicio" element={<HomePage/>}/><Route element={<RoleRoute roles={['PLANIFICADOR','ADMIN_TI','ASESOR','JEFATURA']}/>}><Route path="/planificacion" element={<PlanningPage/>}/><Route path="/seguimiento" element={<TrackingPage/>}/><Route path="/seguimiento/:planId" element={<TrackingDetailPage/>}/></Route><Route element={<RoleRoute roles={['PLANIFICADOR','ADMIN_TI']}/>}><Route path="/planificacion/importar" element={<ImportPlanningPage/>}/><Route path="/rutas/nueva" element={<RouteAssignmentPage/>}/></Route><Route element={<RoleRoute roles={['JEFATURA','ADMIN_TI','PLANIFICADOR']}/>}><Route path="/indicadores" element={<IndicatorsPage/>}/></Route><Route element={<RoleRoute roles={['ADMIN_TI']}/>}><Route path="/usuarios" element={<UsersPage/>}/><Route path="/auditoria" element={<AuditPage/>}/></Route><Route element={<RoleRoute roles={['CONDUCTOR']}/>}><Route path="/conductor/mi-ruta" element={<DriverRoutePage/>}/><Route path="/conductor/pedidos/:planId" element={<DriverOrderPage/>}/></Route></Route></Route><Route path="/" element={<Navigate to="/inicio" replace/>}/><Route path="*" element={<Navigate to="/inicio" replace/>}/></Routes>}
