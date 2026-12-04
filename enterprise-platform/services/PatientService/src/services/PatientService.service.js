const PatientServiceModel = require('../models/PatientService.model');
const PatientServicePublisher = require('../events/publishers/PatientService.publisher');

class PatientServiceService {
  static async getAll() {
    return await PatientServiceModel.findAll();
  }

  static async create(payload, correlationId) {
    const created = await PatientServiceModel.create(payload);
    await PatientServicePublisher.publishCreated(created, correlationId);
    return created;
  }
}

module.exports = PatientServiceService;
