/** HU-144: cuerpo de PUT /api/documents/{id}; solo la categoría es editable (null la elimina). */
export interface DocumentUpdateRequest {
  category: string | null;
}
