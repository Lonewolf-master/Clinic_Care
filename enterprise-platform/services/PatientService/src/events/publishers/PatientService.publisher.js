exports.publishCreated = async (payload, correlationId) => {
  // Connect to RabbitMQ / Kafka here
  console.log(`[EVENT: PatientService.created] CorrelationID: ${correlationId}`, payload);
};
