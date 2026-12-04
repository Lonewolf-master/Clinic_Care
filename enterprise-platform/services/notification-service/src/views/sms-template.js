import { AppError } from '../utils/errors.js';

export function renderSmsTemplate(template, variables) {
  if (!template || !variables || typeof variables !== 'object') {
    throw new AppError(500, 'ERR_TEMPLATE_UNAVAILABLE', 'SMS template is unavailable');
  }
  const rendered = template.replace(/\{([A-Za-z]+)\}/g, (placeholder, name) => {
    if (!Object.hasOwn(variables, name)) {
      throw new AppError(500, 'ERR_TEMPLATE_INVALID', 'SMS template requires unavailable data');
    }
    const value = variables[name];
    if (typeof value !== 'string' || /[\r\n]/.test(value)) {
      throw new AppError(500, 'ERR_TEMPLATE_INVALID', 'SMS template data is invalid');
    }
    return value;
  });
  if (rendered.length > 160) {
    throw new AppError(422, 'ERR_VALIDATION', 'Rendered SMS exceeds the single-segment limit');
  }
  return rendered;
}
