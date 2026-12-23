/** Object.keys skips symbols, even when they're enumerable. */
export function keys(value: object) {
  return Reflect.ownKeys(value).filter((key) =>
    Object.prototype.propertyIsEnumerable.call(value, key),
  );
}
