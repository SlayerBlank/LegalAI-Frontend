import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DocumentoComponent } from './documento-component';
import { CaseResponse, DocumentResponse } from '../../models/documento';

/** HU-144: actualizar la categoría de un documento (PUT /api/documents/{id}). */
const legalCase: CaseResponse = {
  caseId: 5,
  clientId: 1,
  title: 'Caso de prueba',
  description: null,
  status: 'OPEN',
  openedAt: '2026-11-01',
  closedAt: null,
  createdAt: '2026-11-01T10:00:00',
  updatedAt: '2026-11-01T10:00:00',
};
const doc: DocumentResponse = {
  documentId: 31,
  caseId: 5,
  fileName: 'contrato.pdf',
  fileType: 'application/pdf',
  storageUrl: 'abc.pdf',
  category: 'Contrato',
  sizeBytes: 2048,
  processingStatus: 'PROCESSED',
  createdAt: '2026-11-02T10:00:00',
  updatedAt: '2026-11-02T10:00:00',
  extractedTextLength: 120,
  hasExtractedText: true,
};

describe('DocumentoComponent - HU-144 editar categoría', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function mount() {
    const fixture = TestBed.createComponent(DocumentoComponent);
    fixture.detectChanges();
    http.expectOne('/api/cases').flush([legalCase]);
    http.expectOne('/api/cases/5/documents').flush([doc]);
    fixture.detectChanges();
    return fixture;
  }

  function edit(fixture: ReturnType<typeof mount>, value: string) {
    const c = fixture.componentInstance;
    c.openEdit(doc);
    c.editForm.controls.category.setValue(value);
    c.saveEdit();
    return c;
  }

  it('CA-01: envía PUT, avisa y actualiza la tabla y el detalle sin recargar', () => {
    const fixture = mount();
    const c = fixture.componentInstance;
    c.selected = doc;
    edit(fixture, '  Demanda ');
    const req = http.expectOne('/api/documents/31');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ category: 'Demanda' });
    req.flush({ ...doc, category: 'Demanda' });
    fixture.detectChanges();
    expect(c.notice).toBe('Categoría actualizada correctamente.');
    expect(c.editing).toBeNull();
    expect(c.documents[0].category).toBe('Demanda');
    expect(c.selected?.category).toBe('Demanda');
    expect(fixture.nativeElement.querySelector('td:nth-child(2)').textContent).toContain('Demanda');
  });

  it('CA-02: con más de 80 caracteres muestra la validación y no llama a la API', () => {
    const fixture = mount();
    const c = edit(fixture, 'x'.repeat(81));
    fixture.detectChanges();
    http.expectNone('/api/documents/31');
    expect(c.editing).toBe(doc);
    expect(fixture.nativeElement.textContent).toContain(
      'La categoría no puede superar 80 caracteres.',
    );
  });

  it('CA-03: ante un 400 o 404 muestra el mensaje del servidor y conserva lo escrito', () => {
    for (const status of [400, 404]) {
      const fixture = mount();
      const c = edit(fixture, 'Nueva');
      http
        .expectOne('/api/documents/31')
        .flush({ message: `Falla ${status}` }, { status, statusText: 'Error' });
      fixture.detectChanges();
      expect(c.error).toContain(`Falla ${status}`);
      expect(c.editing).toBe(doc);
      expect(c.editForm.controls.category.value).toBe('Nueva');
      expect(c.documents[0].category).toBe('Contrato');
      fixture.destroy();
    }
  });

  it('CA-04: con la categoría vacía envía null y el documento queda sin categoría', () => {
    const fixture = mount();
    const c = edit(fixture, '   ');
    const req = http.expectOne('/api/documents/31');
    expect(req.request.body).toEqual({ category: null });
    req.flush({ ...doc, category: null });
    expect(c.documents[0].category).toBeNull();
  });

  it('el formulario se abre desde la tabla con etiqueta y foco en el campo', async () => {
    const fixture = mount();
    document.body.appendChild(fixture.nativeElement);
    const button = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('tbody button'),
    ).find((b) => b.textContent?.includes('Editar categoría'));
    expect(button?.getAttribute('aria-label')).toBe('Editar categoría de contrato.pdf');
    button!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('[role="dialog"] input') as HTMLInputElement;
    expect(input.closest('label')?.textContent).toContain('Categoría');
    expect(input.value).toBe('Contrato');
    expect(document.activeElement).toBe(input);
  });
});
