import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderConRutas, simularApi } from "../test/utilidades";
import type { Horario, VistaSolicitudProgramar } from "./api";
import { PaginaAgendaEstudios } from "./PaginaAgendaEstudios";
import { PaginaProgramarEstudios } from "./PaginaProgramarEstudios";

const HOY = "2026-11-27";

function solicitud(
  cambios: Partial<VistaSolicitudProgramar> = {},
): VistaSolicitudProgramar {
  return {
    id: 1127,
    folio: "SOL-2026-1127",
    creadaEn: "2026-11-27T16:12:00Z",
    prioridad: "URGENTE",
    motivoUrgencia: "Dolor abdominal intenso; descartar colecistitis.",
    diagnostico: null,
    paciente: {
      id: 60,
      nombre: "María Fernanda Ruiz Salgado",
      edad: 38,
      expediente: "000482",
      curp: "RUSM880314MDFLR05",
    },
    medico: "Dr. Luis Méndez",
    especialidad: "Medicina interna",
    estudios: [
      {
        ordenId: 1,
        folio: "LAB-2026-11-0482",
        codigo: "QS6",
        estudio: "Química sanguínea (6 elementos)",
        tipo: "LABORATORIO",
        area: "Laboratorio",
        prioridad: "URGENTE",
        preparacion: "Ayuno de 8 horas",
        estado: "POR_PROGRAMAR",
        estadoEtiqueta: "Por programar",
        fecha: null,
        hora: null,
        lugar: null,
        noProcede: null,
      },
      {
        ordenId: 2,
        folio: "LAB-2026-11-0483",
        codigo: "BHC",
        estudio: "Biometría hemática completa",
        tipo: "LABORATORIO",
        area: "Laboratorio",
        prioridad: "URGENTE",
        preparacion: "Sin preparación",
        estado: "POR_LLEGAR",
        estadoEtiqueta: "Sin cita · hoy",
        fecha: HOY,
        hora: null,
        lugar: null,
        noProcede: null,
      },
      {
        ordenId: 3,
        folio: "IMG-2026-11-0091",
        codigo: "USABD",
        estudio: "Ultrasonido abdominal",
        tipo: "IMAGEN",
        area: "Imagenología",
        prioridad: "URGENTE",
        preparacion: "Ayuno de 6 horas",
        estado: "POR_PROGRAMAR",
        estadoEtiqueta: "Por programar",
        fecha: null,
        hora: null,
        lugar: null,
        noProcede: null,
      },
    ],
    laboratorio: {
      ordenes: [1],
      estudios: ["Química sanguínea (6 elementos)"],
      modulos: ["Módulo 1", "Módulo 2"],
      ayunoHoras: 8,
      indicaciones:
        "Ayuno de 8 horas; puedes tomar agua. Llega 15 minutos antes.",
      hayUrgenteSinCita: true,
      propuesta: { fecha: "2026-11-28", lugar: "Módulo 1", hora: "07:00" },
      urgente: true,
      sinHorarioHoy: false,
    },
    imagen: [
      {
        ordenId: 3,
        folio: "IMG-2026-11-0091",
        estudio: "Ultrasonido abdominal",
        modalidad: "Ultrasonido",
        prioridad: "URGENTE",
        salas: [
          {
            id: 1,
            clave: "US-1",
            equipo: "Ultrasonido Philips EPIQ 7",
            disponible: true,
          },
          {
            id: 2,
            clave: "US-2",
            equipo: "Ultrasonido GE Logiq E10",
            disponible: true,
          },
        ],
        indicaciones: "Ayuno de 6 horas y vejiga llena.",
        sinHorarioHoy: false,
        propuesta: { fecha: HOY, salaId: 2, hora: "13:00" },
      },
    ],
    hoy: HOY,
    ...cambios,
  };
}

const horarios = (
  lista: [string, boolean, boolean?][],
): { fecha: string; horarios: Horario[] } => ({
  fecha: HOY,
  horarios: lista.map(([hora, ocupado, pasado]) => ({
    hora,
    ocupado,
    pasado: pasado ?? false,
  })),
});

function ruta(params: Record<string, string>) {
  return `GET /api/programacion/horarios?${new URLSearchParams(params)}`;
}

describe("Programar cita de estudios (05b)", () => {
  beforeEach(() => {
    document.cookie = "XSRF-TOKEN=token";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lista las solicitudes por programar con todos los botones iguales", async () => {
    simularApi({
      "GET /api/programacion/solicitudes": {
        status: 200,
        cuerpo: [
          {
            id: 1127,
            folio: "SOL-2026-1127",
            creadaEn: "2026-11-27T16:12:00Z",
            prioridad: "URGENTE",
            pacienteId: 60,
            paciente: "María Fernanda Ruiz Salgado",
            expediente: "000482",
            medico: "Dr. Luis Méndez",
            estudios: [
              "Química sanguínea (6 elementos)",
              "Ultrasonido abdominal",
            ],
          },
          {
            id: 1130,
            folio: "SOL-2026-1130",
            creadaEn: "2026-11-27T17:00:00Z",
            prioridad: "ORDINARIA",
            pacienteId: 61,
            paciente: "Juan Ramos Ortiz",
            expediente: "000490",
            medico: "Dra. Elena López",
            estudios: ["Examen general de orina"],
          },
        ],
      },
    });
    renderConRutas(
      [{ path: "/estudios/programar", element: <PaginaProgramarEstudios /> }],
      "/estudios/programar",
    );

    expect(
      await screen.findByText("Solicitudes pendientes · 2 por programar"),
    ).toBeInTheDocument();
    const primera = screen.getByRole("row", {
      name: /María Fernanda Ruiz Salgado/,
    });
    expect(primera).toHaveTextContent(
      "Química sanguínea, Ultrasonido abdominal",
    );
    expect(primera).toHaveTextContent("Urgente");
    // Revisión del 03/12: el primero morado y los demás blancos confundía.
    expect(
      within(primera).getByRole("link", { name: "Programar" }),
    ).toHaveClass("boton--secundario");
    expect(
      within(screen.getByRole("row", { name: /Juan Ramos/ })).getByRole(
        "link",
        { name: "Programar" },
      ),
    ).toHaveClass("boton--secundario");
  });

  it("programa laboratorio e imagen con los horarios elegidos y confirma el envío al paciente", async () => {
    // Después de programar, la solicitud se vuelve a leer ya sin estudios por programar.
    let programada = false;
    const despues = solicitud({
      laboratorio: null,
      imagen: [],
      estudios: solicitud().estudios.map((e) =>
        e.estado === "POR_PROGRAMAR"
          ? {
              ...e,
              estado: "POR_LLEGAR",
              estadoEtiqueta: "Programada",
              fecha: HOY,
              hora: "13:30",
            }
          : e,
      ),
    });
    const api = simularApi({
      "GET /api/programacion/solicitudes/1127": () => ({
        status: 200,
        cuerpo: programada ? despues : solicitud(),
      }),
      [ruta({ tipo: "LABORATORIO", fecha: "2026-11-28", lugar: "Módulo 1" })]: {
        status: 200,
        cuerpo: horarios([
          ["07:00", false],
          ["07:30", true],
          ["08:00", false],
        ]),
      },
      [ruta({ tipo: "IMAGEN", fecha: HOY, sala: "2", orden: "3" })]: {
        status: 200,
        cuerpo: horarios([
          ["11:30", false, true],
          ["12:00", true],
          ["12:30", true],
          ["13:00", false],
          ["13:30", false],
        ]),
      },
      "POST /api/programacion/solicitudes/1127": () => {
        programada = true;
        return {
          status: 200,
          cuerpo: {
            pacienteConCorreo: true,
            programados: [
              {
                ordenId: 1,
                estudio: "Química sanguínea (6 elementos)",
                fecha: "2026-11-28",
                hora: "08:00",
                lugar: "Módulo 1",
                indicaciones: null,
              },
              {
                ordenId: 3,
                estudio: "Ultrasonido abdominal",
                fecha: HOY,
                hora: "13:30",
                lugar: "US-2",
                indicaciones: null,
              },
            ],
          },
        };
      },
    });
    renderConRutas(
      [{ path: "/estudios/programar", element: <PaginaProgramarEstudios /> }],
      "/estudios/programar?solicitud=1127",
    );
    const u = userEvent.setup();

    expect(
      await screen.findByText("María Fernanda Ruiz Salgado · 38 años"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Solicitó: Dr. Luis Méndez \(Medicina interna\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Motivo de la urgencia: Dolor abdominal intenso; descartar colecistitis.",
      ),
    ).toBeInTheDocument();
    const tabla = screen.getByRole("region", { name: "Estudios solicitados" });
    expect(
      within(tabla).getByRole("row", { name: /Química sanguínea/ }),
    ).toHaveTextContent("Por programar");
    expect(
      within(tabla).getByRole("row", { name: /Biometría/ }),
    ).toHaveTextContent("Sin cita · hoy");
    expect(
      screen.getByRole("note"),
    ).toHaveTextContent(
      "Se agrupan en una sola toma" + "La biometría es urgente: si el paciente llega hoy, se toma sin cita. Requiere ayuno de 8 h.",
    );

    // Laboratorio: el horario ocupado está deshabilitado; se elige otro.
    const lab = screen.getByRole("region", { name: "Laboratorio" });
    expect(
      await within(lab).findByRole("button", { name: "07:30 · ocupado" }),
    ).toBeDisabled();
    await u.click(within(lab).getByRole("button", { name: "08:00" }));
    expect(within(lab).getByRole("button", { name: "08:00" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Imagen: el horario que ya pasó no se muestra; viene propuesto 13:00 y se cambia a 13:30.
    const img = screen.getByRole("region", {
      name: "Imagenología · Ultrasonido abdominal",
    });
    expect(
      await within(img).findByRole("button", { name: "12:00 · ocupado" }),
    ).toBeDisabled();
    expect(
      within(img).queryByRole("button", { name: "11:30" }),
    ).not.toBeInTheDocument();
    expect(within(img).getByRole("button", { name: "13:00" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(img).getByText(/vejiga llena\. Se envían por correo y al portal/),
    ).toBeInTheDocument();
    await u.click(within(img).getByRole("button", { name: "13:30" }));

    await u.click(
      screen.getByRole("button", { name: "Programar y enviar recordatorio" }),
    );

    const envio = api.mock.calls.find(
      ([url, init]) =>
        url === "/api/programacion/solicitudes/1127" && init?.method === "POST",
    );
    expect(JSON.parse(envio![1]!.body as string)).toEqual({
      laboratorio: { fecha: "2026-11-28", lugar: "Módulo 1", hora: "08:00" },
      imagen: [
        { ordenId: 3, fecha: HOY, salaId: 2, hora: "13:30", urgencias: false },
      ],
    });
    const exito = await screen.findByRole("status");
    expect(exito).toHaveTextContent("Citas programadas");
    expect(exito).toHaveTextContent(
      "Se envió confirmación y recordatorio al paciente (correo y portal)",
    );
    expect(exito).toHaveTextContent(
      "Ultrasonido abdominal: 27/11/2026 · 13:30 · US-2",
    );
    // La tabla se actualiza y la confirmación sigue a la vista.
    expect(
      await within(tabla).findByRole("row", { name: /Ultrasonido/ }),
    ).toHaveTextContent("Programada");
    await expect(
      within(tabla).findByRole("row", { name: /Ultrasonido/ }),
    ).resolves.toHaveTextContent("13:30");
    expect(screen.getByRole("status")).toHaveTextContent("Citas programadas");
    expect(
      screen.queryByText(
        "Todos los estudios de esta solicitud ya están programados.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Programar y enviar recordatorio" }),
    ).not.toBeInTheDocument();
  });

  it("un estudio urgente sin horario hoy avisa al médico o toma el turno de urgencias", async () => {
    const sinLab = solicitud({
      laboratorio: null,
      imagen: [
        {
          ...solicitud().imagen[0],
          sinHorarioHoy: true,
          propuesta: { fecha: "2026-11-28", salaId: 1, hora: "07:00" },
        },
      ],
    });
    const api = simularApi({
      "GET /api/programacion/solicitudes/1127": { status: 200, cuerpo: sinLab },
      [ruta({ tipo: "IMAGEN", fecha: HOY, sala: "1", orden: "3" })]: {
        status: 200,
        cuerpo: horarios([
          ["12:00", false, true],
          ["12:30", true],
          ["13:00", true],
        ]),
      },
      "POST /api/programacion/ordenes/3/sin-horario": { status: 204 },
      "POST /api/programacion/solicitudes/1127": {
        status: 200,
        cuerpo: {
          pacienteConCorreo: false,
          programados: [
            {
              ordenId: 3,
              estudio: "Ultrasonido abdominal",
              fecha: HOY,
              hora: null,
              lugar: "US-1",
              indicaciones: null,
            },
          ],
        },
      },
    });
    renderConRutas(
      [{ path: "/estudios/programar", element: <PaginaProgramarEstudios /> }],
      "/estudios/programar?solicitud=1127",
    );
    const u = userEvent.setup();

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent(
      "Estudio urgente sin horario disponible para el día solicitado",
    );
    expect(alerta).toHaveTextContent(
      "No hay horarios de ultrasonido hoy. Avisa al médico o asigna el turno de urgencias de imagen.",
    );

    await u.click(
      within(alerta).getByRole("button", { name: "Avisar al médico" }),
    );
    expect(api).toHaveBeenCalledWith(
      "/api/programacion/ordenes/3/sin-horario",
      expect.objectContaining({ method: "POST" }),
    );
    expect(
      await screen.findByText(/Se avisó al médico que lo pidió/),
    ).toBeInTheDocument();
  });

  it("el turno de urgencias programa hoy sin hora", async () => {
    const urgente = solicitud({
      laboratorio: null,
      imagen: [
        { ...solicitud().imagen[0], sinHorarioHoy: true, propuesta: null },
      ],
    });
    const api = simularApi({
      "GET /api/programacion/solicitudes/1127": {
        status: 200,
        cuerpo: urgente,
      },
      [ruta({ tipo: "IMAGEN", fecha: HOY, sala: "1", orden: "3" })]: {
        status: 200,
        cuerpo: horarios([["13:00", true]]),
      },
      "POST /api/programacion/solicitudes/1127": {
        status: 200,
        cuerpo: {
          pacienteConCorreo: true,
          programados: [
            {
              ordenId: 3,
              estudio: "Ultrasonido abdominal",
              fecha: HOY,
              hora: null,
              lugar: "US-1",
              indicaciones: null,
            },
          ],
        },
      },
    });
    renderConRutas(
      [{ path: "/estudios/programar", element: <PaginaProgramarEstudios /> }],
      "/estudios/programar?solicitud=1127",
    );
    const u = userEvent.setup();

    await u.click(
      within(await screen.findByRole("alert")).getByRole("button", {
        name: "Turno de urgencias",
      }),
    );
    expect(
      screen.getByText(/Turno de urgencias de imagen hoy/),
    ).toBeInTheDocument();
    await u.click(
      screen.getByRole("button", { name: "Programar y enviar recordatorio" }),
    );

    const envio = api.mock.calls.find(
      ([url, init]) =>
        url === "/api/programacion/solicitudes/1127" && init?.method === "POST",
    );
    expect(JSON.parse(envio![1]!.body as string).imagen).toEqual([
      { ordenId: 3, fecha: HOY, salaId: 1, hora: null, urgencias: true },
    ]);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Ultrasonido abdominal: 27/11/2026 · turno de urgencias · US-1",
    );
  });

  it("laboratorio urgente sin horario hoy: mismo error que imagen, aviso al médico o turno de urgencias", async () => {
    const soloLab = solicitud({
      imagen: [],
      estudios: solicitud().estudios.filter((e) => e.tipo === "LABORATORIO"),
      laboratorio: { ...solicitud().laboratorio!, sinHorarioHoy: true, propuesta: { fecha: "2026-11-28", lugar: "Módulo 1", hora: "07:00" } },
    });
    const api = simularApi({
      "GET /api/programacion/solicitudes/1127": { status: 200, cuerpo: soloLab },
      [ruta({ tipo: "LABORATORIO", fecha: HOY, lugar: "Módulo 1" })]: {
        status: 200,
        cuerpo: horarios([
          ["07:00", false, true],
          ["13:00", true],
          ["13:20", true],
        ]),
      },
      "POST /api/programacion/ordenes/1/sin-horario": { status: 204 },
      "POST /api/programacion/solicitudes/1127": {
        status: 200,
        cuerpo: {
          pacienteConCorreo: true,
          programados: [{ ordenId: 1, estudio: "Química sanguínea (6 elementos)", fecha: HOY, hora: null, lugar: "Módulo 1", indicaciones: null }],
        },
      },
    });
    renderConRutas(
      [{ path: "/estudios/programar", element: <PaginaProgramarEstudios /> }],
      "/estudios/programar?solicitud=1127",
    );
    const u = userEvent.setup();

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Estudio urgente sin horario disponible para el día solicitado");
    expect(alerta).toHaveTextContent("No hay horarios de laboratorio hoy. Avisa al médico o asigna el turno de urgencias.");
    await u.click(within(alerta).getByRole("button", { name: "Turno de urgencias" }));
    expect(screen.getByText(/Turno de urgencias de laboratorio hoy en Módulo 1/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Programar y enviar recordatorio" }));

    const envio = api.mock.calls.find(([url, init]) => url === "/api/programacion/solicitudes/1127" && init?.method === "POST");
    expect(JSON.parse(envio![1]!.body as string).laboratorio).toEqual({ fecha: HOY, lugar: "Módulo 1", hora: null, urgencias: true });
    const exito = await screen.findByRole("status");
    expect(exito).toHaveTextContent("aparecen en la agenda de laboratorio.");
  });

  it("agenda de estudios: lo programado del día con su hora, lugar, motivo de urgencia y asistencia", async () => {
    const api = simularApi({
      "GET /api/programacion/agenda": {
        status: 200,
        cuerpo: {
          fecha: HOY,
          area: "LABORATORIO",
          filas: [
            { clave: "a", hora: "Sin cita", pacienteId: 1, paciente: "Ximena Robles Díaz", expediente: "000278", estudios: ["Biometría hemática completa"], lugar: null, prioridad: "URGENTE", motivoUrgencia: "Dolor abdominal intenso.", estado: "POR_LLEGAR", estadoEtiqueta: "Sin cita · hoy", asistenciaConfirmada: false },
            { clave: "b", hora: "08:20", pacienteId: 2, paciente: "Héctor Muñoz Paredes", expediente: "000279", estudios: ["Examen general de orina"], lugar: "Módulo 2", prioridad: "ORDINARIA", motivoUrgencia: null, estado: "POR_LLEGAR", estadoEtiqueta: "Por llegar", asistenciaConfirmada: true },
          ],
        },
      },
      "GET /api/programacion/agenda?fecha=2026-11-28": { status: 200, cuerpo: { fecha: "2026-11-28", area: "LABORATORIO", filas: [] } },
    });
    renderConRutas([{ path: "/", element: <PaginaAgendaEstudios /> }]);
    const u = userEvent.setup();

    expect(await screen.findByText("Agenda de laboratorio", { exact: false })).toBeInTheDocument();
    const tabla = screen.getByRole("region", { name: "Estudios programados" });
    expect(within(tabla).getByRole("columnheader", { name: "Toma de muestra" })).toBeInTheDocument();
    const ximena = within(tabla).getByRole("row", { name: /Ximena Robles/ });
    expect(ximena).toHaveTextContent("Sin cita");
    expect(ximena).toHaveTextContent("Motivo: Dolor abdominal intenso.");
    const hector = within(tabla).getByRole("row", { name: /Héctor Muñoz/ });
    expect(hector).toHaveTextContent("08:20");
    expect(hector).toHaveTextContent("Módulo 2");
    expect(hector).toHaveTextContent("✓ Confirmó asistencia");

    await u.click(screen.getByRole("button", { name: "Día siguiente →" }));
    expect(await screen.findByText("No hay estudios programados este día.")).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/api/programacion/agenda?fecha=2026-11-28", expect.anything());
  });
});
