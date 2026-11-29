import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SummaryResponse } from '../../../models/response/summary-response';
import { ResumenesPorTipoComponent } from './resumenes-por-tipo';

const FILTER = '/api/summaries/filter';
const CASES = '/api/cases';

function summary(summaryId: number, caseId: number, summaryType: string, createdAt: string) {
  return {
    summaryId,
    caseId,
    documentId: null,
    summaryType,
    content: 'Resumen',
    generatedByUserId: 1,
    createdAt,
  } satisfies SummaryResponse;
}

const summaries = [
  summary(1, 10, 'Ejecutivo', '2026-11-01T10:00:00'),
  summary(2, 10, 'Ejecutivo', '2026-11-03T10:00:00'),
  summary(3, 11, 'Técnico', '2026-11-20T10:00:00'),
];

describe('ResumenesPorTipoComponent (HU-138)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('legalai-language');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function mount(rows: SummaryResponse[] = summaries) {
    const f = TestBed.createComponent(ResumenesPorTipoComponent);
    f.detectChanges();
    http.expectOne(CASES).flush([]);
    const request = http.expectOne(FILTER);
    expect(request.request.params.keys()).toEqual([]);
    request.flush(rows);
    f.detectChanges();
    await f.whenStable();
    return f;
  }

  it('CA-01: cantidad de resúmenes por tipo, de mayor a menor', async () => {
    const f = await mount();
    expect(f.componentInstance.rows().map((r) => [r.label, r.count])).toEqual([
      ['Ejecutivo', 2],
      ['Técnico', 1],
    ]);
    expect(f.nativeElement.querySelector('canvas')).not.toBeNull();
  });

  it('CA-02: el filtro parcial por fecha consulta /filter', async () => {
    const f = await mount();
    const c = f.componentInstance;
    c.from.set('2026-11-10');
    c.apply();
    const request = http.expectOne((r) => r.url === FILTER);
    expect(request.request.params.keys()).toEqual(['createdFrom']);
    expect(request.request.params.get('createdFrom')).toBe('2026-11-10');
    request.flush([summaries[2]]);
    expect(c.rows().map((r) => [r.label, r.count])).toEqual([['Técnico', 1]]);
  });

  it('CA-02: agrupa también resúmenes que llegan asociados solo a un documento', async () => {
    const f = await mount();
    const c = f.componentInstance;
    c.caseId.set(10);
    c.apply();
    const request = http.expectOne((r) => r.url === FILTER);
    expect(request.request.params.keys()).toEqual(['caseId']);
    request.flush([{ ...summaries[0], caseId: null, documentId: 22 }, summaries[1]]);
    expect(c.rows().map((r) => [r.label, r.count])).toEqual([['Ejecutivo', 2]]);
  });

  it('reintenta la misma consulta tras un error de la API', async () => {
    const f = await mount();
    const c = f.componentInstance;
    c.to.set('2026-11-01');
    c.apply();
    http
      .expectOne((r) => r.url === FILTER)
      .flush(null, { status: 500, statusText: 'Server error' });
    expect(c.query.status()).toBe('error');
    c.query.retry();
    const retry = http.expectOne((r) => r.url === FILTER);
    expect(retry.request.params.get('createdTo')).toBe('2026-11-01');
    retry.flush([summaries[0]]);
    expect(c.query.status()).toBe('ready');
  });

  it('CA-03: sin resúmenes para los filtros muestra que no hay datos', async () => {
    const f = await mount();
    const c = f.componentInstance;
    c.from.set('2027-01-01');
    c.apply();
    http.expectOne((r) => r.url === FILTER).flush([]);
    f.detectChanges();
    expect(c.query.empty()).toBe(true);
    expect(f.nativeElement.textContent).toContain('No hay datos para los filtros seleccionados');
  });

  it('rango invertido: error sin llamar a la API', async () => {
    const f = await mount();
    const c = f.componentInstance;
    c.from.set('2026-12-01');
    c.to.set('2026-11-01');
    c.apply();
    http.expectNone((r) => r.url === FILTER);
    expect(c.filterError()).toBe('reports.errRange');
  });
});
