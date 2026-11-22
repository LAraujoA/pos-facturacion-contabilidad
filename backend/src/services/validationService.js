/**
 * Servicio Centralizado de Validación y Manejo de Errores de SQL Server
 */

export function formatDbError(err) {
  const msg = err?.message || '';
  const code = err?.number || err?.originalError?.info?.number;

  // Error 2627 o 2601: Violación de clave única / duplicados en SQL Server
  if (code === 2627 || code === 2601 || msg.includes('UNIQUE KEY') || msg.includes('duplicate key')) {
    const dupMatch = msg.match(/\(([^)]+)\)/);
    const dupValue = dupMatch ? dupMatch[1] : '';
    return dupValue
      ? `El registro con el código o identificador "${dupValue}" ya existe en el sistema. Usa uno diferente.`
      : 'Ya existe un registro idéntico en la base de datos. Verifica que no esté duplicado.';
  }

  // Error 547: Violación de llave foránea (referencia inexistente o con movimientos)
  if (code === 547 || msg.includes('FOREIGN KEY')) {
    return 'No se puede completar la operación porque hace referencia a un registro que no existe o tiene movimientos asociados.';
  }

  // Error 8152 / 2628: Texto excede el tamaño máximo de la columna
  if (code === 8152 || code === 2628 || msg.includes('truncated')) {
    return 'Uno de los textos ingresados supera la longitud máxima permitida.';
  }

  // Si es una validación de negocio lanzada por nosotros, devolverla limpia
  return msg || 'Ocurrió un error inesperado al procesar la operación.';
}

export function validatePositiveNumber(value, fieldName) {
  const num = Number(value);
  if (isNaN(num) || num <= 0) {
    throw new Error(`El campo "${fieldName}" debe ser un número mayor a cero.`);
  }
  return num;
}