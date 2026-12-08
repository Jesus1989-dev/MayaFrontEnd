import { createBrowserRouter } from 'react-router'
import { PaginaAgenda } from '../agenda/PaginaAgenda'
import { PaginaLogin } from '../auth/PaginaLogin'
import { PaginaDefinirContrasena } from '../auth/PaginaDefinirContrasena'
import { PaginaAltaPersonal } from '../administracion/PaginaAltaPersonal'
import { PaginaBajas } from '../administracion/PaginaBajas'
import { PaginaUsuarios } from '../administracion/PaginaUsuarios'
import { PaginaBitacora } from '../auditoria/PaginaBitacora'
import { PaginaHistorial } from '../auditoria/PaginaHistorial'
import { RedireccionInicio } from '../auth/RedireccionInicio'
import { RutaProtegida } from '../auth/RutaProtegida'
import { PaginaCitasMedico } from '../consulta/PaginaCitasMedico'
import { PaginaConsulta } from '../consulta/PaginaConsulta'
import { PaginaCitasHoy } from '../enfermeria/PaginaCitasHoy'
import { PaginaSomatometria } from '../enfermeria/PaginaSomatometria'
import { PaginaAgendaLab } from '../laboratorio/PaginaAgendaLab'
import { PaginaEquiposLab } from '../laboratorio/PaginaEquiposLab'
import { PaginaLlegadasLab } from '../laboratorio/PaginaLlegadasLab'
import { PaginaMuestra } from '../laboratorio/PaginaMuestra'
import { PaginaTrabajo } from '../laboratorio/PaginaTrabajo'
import { PaginaBuscarPaciente } from '../pacientes/PaginaBuscarPaciente'
import { PaginaRegistroPaciente } from '../pacientes/PaginaRegistroPaciente'
import { PaginaConfiguracionLaboratorio } from '../laboratorio/PaginaConfiguracionLaboratorio'
import { PaginaConfiguracionPortal } from '../portal/PaginaConfiguracionPortal'
import { PaginaVisibilidad } from '../portal/PaginaVisibilidad'
import { PaginaAgendaEspecialista } from '../gabinete/PaginaAgendaEspecialista'
import { PaginaAverias } from '../gabinete/PaginaAverias'
import { PaginaEstudioImagen } from '../gabinete/PaginaEstudioImagen'
import { PaginaAgendaEstudios } from '../programacion/PaginaAgendaEstudios'
import { PaginaProgramarEstudios } from '../programacion/PaginaProgramarEstudios'
import { PaginaLlegadasGabinete } from '../gabinete/PaginaLlegadasGabinete'
import { PaginaSalas } from '../gabinete/PaginaSalas'
import { PaginaExpediente } from '../resultados/PaginaExpediente'
import { PaginaResultados } from '../resultados/PaginaResultados'
import { PaginaSolicitud } from '../solicitud/PaginaSolicitud'
import { ErrorDeRuta, NoEncontrada } from './paginas'

export const router = createBrowserRouter([
  { path: '/login', element: <PaginaLogin />, errorElement: <ErrorDeRuta /> },
  { path: '/definir-contrasena', element: <PaginaDefinirContrasena />, errorElement: <ErrorDeRuta /> },
  // maya-main manda el enlace de alta y de recuperación a /restablecer-contrasena?token=… (maya.correo.url-restablecer).
  { path: '/restablecer-contrasena', element: <PaginaDefinirContrasena />, errorElement: <ErrorDeRuta /> },
  {
    path: '/',
    element: <RutaProtegida />,
    errorElement: <ErrorDeRuta />,
    children: [
      { index: true, element: <RedireccionInicio /> },
      { path: 'recepcion/registro', element: <PaginaRegistroPaciente /> },
      { path: 'recepcion/buscar', element: <PaginaBuscarPaciente /> },
      { path: 'recepcion/agenda', element: <PaginaAgenda /> },
      { path: 'enfermeria/citas', element: <PaginaCitasHoy /> },
      { path: 'enfermeria/somatometria', element: <PaginaSomatometria /> },
      { path: 'medico/citas', element: <PaginaCitasMedico /> },
      { path: 'medico/somatometria', element: <PaginaSomatometria /> },
      { path: 'medico/consulta', element: <PaginaConsulta /> },
      { path: 'medico/solicitud', element: <PaginaSolicitud /> },
      { path: 'medico/expediente', element: <PaginaExpediente /> },
      { path: 'medico/resultados', element: <PaginaResultados /> },
      { path: 'medico/portal', element: <PaginaVisibilidad /> },
      { path: 'laboratorio/llegadas', element: <PaginaLlegadasLab /> },
      { path: 'laboratorio/agenda', element: <PaginaAgendaLab /> },
      { path: 'laboratorio/trabajo', element: <PaginaTrabajo vista="trabajo" /> },
      { path: 'laboratorio/muestra', element: <PaginaMuestra /> },
      { path: 'laboratorio/validar', element: <PaginaTrabajo vista="validar" /> },
      { path: 'laboratorio/equipos', element: <PaginaEquiposLab /> },
      { path: 'estudios/programar', element: <PaginaProgramarEstudios /> },
      { path: 'estudios/agenda', element: <PaginaAgendaEstudios /> },
      { path: 'gabinete/llegadas', element: <PaginaLlegadasGabinete /> },
      { path: 'gabinete/salas', element: <PaginaSalas /> },
      { path: 'imagen/agenda', element: <PaginaAgendaEspecialista /> },
      { path: 'imagen/averias', element: <PaginaAverias /> },
      { path: 'imagen/estudio', element: <PaginaEstudioImagen />, handle: { pantallaCompleta: true } },
      { path: 'admin/portal', element: <PaginaConfiguracionPortal /> },
      { path: 'admin/laboratorio', element: <PaginaConfiguracionLaboratorio /> },
      { path: 'admin/usuarios', element: <PaginaUsuarios /> },
      { path: 'admin/alta', element: <PaginaAltaPersonal /> },
      { path: 'admin/bajas', element: <PaginaBajas /> },
      { path: 'admin/bitacora', element: <PaginaBitacora /> },
      { path: 'auditoria/bitacora', element: <PaginaBitacora /> },
      { path: 'auditoria/expediente', element: <PaginaHistorial /> },
      { path: 'auditoria/usuarios', element: <PaginaUsuarios soloLectura /> },
      { path: '*', Component: NoEncontrada },
    ],
  },
])
