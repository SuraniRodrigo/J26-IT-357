import { apiRequest } from './apiClient';

export async function optimizeProduction(payload) {
  const {
    product_id,
    material_requirement,
    material_shortage,
    material_availability_flag,
    production_capacity,
    machines,
    machine_availability,
    disruption_flag = false,
    priority_level = 1,
  } = payload;

  return apiRequest('/api/production/optimize', {
    method: 'POST',
    body: JSON.stringify({
      product_id,
      material_requirement,
      material_shortage,
      material_availability_flag,
      production_capacity,
      machines,
      machine_availability,
      disruption_flag,
      priority_level,
    }),
  });
}

export async function recalculateSchedule(payload) {
  return apiRequest('/api/v1/optimizer/recalculate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
