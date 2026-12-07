# ClinicCare Clinical Field and Range Standards

## ANC, Partograph and Delivery Capture

**Facility:** Santé Plus Polyclinic, Bamenda, Cameroon\
**Module:** Maternity & Antenatal Care (ANC)\
**Document type:** Clinical standards recommendation and decision
baseline\
**Status:** Proposed --- requires Clinical Lead and Product Owner
approval\
**Version:** 1.0

------------------------------------------------------------------------

## 1. Purpose

This document recommends which clinical standards should govern the ANC,
labour partograph and delivery-capture features in ClinicCare. It
establishes a standards hierarchy, proposed field coverage,
implementation safeguards and decisions requiring formal clinical
approval.

This document is a recommendation, not a substitute for current Cameroon
Ministry of Public Health guidance or a signed facility clinical
protocol.

## 2. Recommended authority hierarchy

ClinicCare should use the following hierarchy:

1.  **Cameroon Ministry of Public Health (MINSANTE):** authoritative
    local clinical and reporting requirements.
2.  **World Health Organization (WHO):** evidence-based guidance where
    national standards are silent, incomplete or require updating.
3.  **Santé Plus Polyclinic approved clinical protocol:** the
    operational rules signed off by the facility's clinical leadership
    and used to configure the software.
4.  **ClinicCare FRS/SRS:** software requirements only. They must not
    independently define clinical thresholds or override clinical
    guidance.

Where sources conflict, the conflict must be recorded and resolved by
the Clinical Lead before the relevant validation or alert is activated.

## 3. Standards recommended by area

  -----------------------------------------------------------------------
  Area                    Recommended authority   ClinicCare
                                                  implementation
                                                  direction
  ----------------------- ----------------------- -----------------------
  ANC visits and schedule MINSANTE + WHO ANC      Use Cameroon national
                          guideline               requirements, aligned
                                                  with WHO's minimum
                                                  eight-contact model,
                                                  subject to facility
                                                  approval

  ANC clinical fields     MINSANTE first; WHO     Capture maternal
                          recommendations for     history, observations,
                          gaps                    fetal assessment,
                                                  screening, preventive
                                                  care and risk
                                                  documentation

  ANC numeric ranges      Approved                Configure approved
                          MINSANTE/facility       limits, units, warning
                          clinical protocol       thresholds and
                                                  escalation rules

  Labour monitoring       MINSANTE, with a        Use one approved
                          decision on WHO Labour  labour-monitoring chart
                          Care Guide adoption     and its corresponding
                                                  observation rules

  Delivery outcomes       MINSANTE maternity and  Capture maternal
                          newborn-care            outcome, complications,
                          standards + WHO         newborn outcome and
                          guidance                immediate newborn care

  Clinical                WHO ICD-10 or relevant  Use standardized
  classifications         updates as adopted      diagnosis and outcome
                          locally                 codes where applicable
  -----------------------------------------------------------------------

## 4. ANC standards and field coverage

WHO recommends a minimum of eight antenatal care contacts. Its reference
schedule is:

  Contact   Reference timing
  --------- ------------------
  1         Up to 12 weeks
  2         20 weeks
  3         26 weeks
  4         30 weeks
  5         34 weeks
  6         36 weeks
  7         38 weeks
  8         40 weeks

Cameroon's MINSANTE *Normes et Standards en SR/PF au Cameroun* (March
2018) also specifies at least eight ANC contacts and describes core
activities such as weight, blood pressure, urine testing, obstetric
examination, ultrasound, infection screening, malaria prevention and
supplementation.

**Recommendation:** use MINSANTE as the local baseline and the WHO
eight-contact model as the reference schedule. The Clinical Lead should
approve any local adaptation before the schedule is configured.

### 4.1 Proposed ANC data dictionary coverage

The ANC data dictionary should cover:

-   **Pregnancy dating:** last menstrual period (LMP), estimated date of
    delivery (EDD), gestational age and dating method.
-   **Obstetric history:** gravidity, parity, previous pregnancies and
    complications.
-   **Maternal observations:** blood pressure, weight and other
    measurements approved by the facility.
-   **Laboratory and screening results:** blood group, rhesus factor,
    haemoglobin, urine findings and infection screening.
-   **Fetal assessment:** fetal heart rate, fetal movements and
    presentation where appropriate.
-   **Preventive care:** supplements, vaccination and malaria
    prevention.
-   **Risk assessment:** identified risk, severity, action taken,
    referral and review.

This is proposed field coverage, not a claim that every field is
mandatory at every ANC contact. The approved clinical protocol must
define which fields are required at enrollment and at each contact.

## 5. Partograph and Labour Care Guide

There is an important standards decision for labour monitoring.

### 5.1 Traditional MINSANTE partograph

Cameroon's March 2018 national standards refer to use of a partogramme
for labour surveillance and describe an older implementation approach
involving cervical dilatation from 4 cm and an alert line.

### 5.2 WHO Labour Care Guide

WHO's Labour Care Guide (LCG) is a newer approach to monitoring labour.
WHO has published implementation resources to support adoption of the
guide as a replacement for the traditional partograph.

### 5.3 Recommendation

Make the WHO Labour Care Guide the preferred design direction, but do
not deploy it as the facility's authoritative chart until clinical
leadership confirms its acceptability under applicable Cameroon guidance
and the facility's approved protocol.

ClinicCare should support a versioned chart configuration so that each
labour episode identifies the standard and version used. It must
distinguish:

-   Traditional partograph records.
-   WHO Labour Care Guide records.
-   The clinical standard and version applied to each labour episode.

Do not mix thresholds, alert lines, observation intervals or
interpretation rules from different chart versions.

### 5.4 Partograph/LCG data principles

-   Store each observation as a timestamped record.
-   Preserve the original value, unit, author and entry timestamp.
-   Record the chart type and version used for the labour episode.
-   Render the chart from saved observations; do not infer missing
    values.
-   Preserve corrections in an audit trail rather than silently
    overwriting observations.
-   Configure observation intervals and alert rules only from the
    selected, approved chart standard.
-   Define who may open, update, review, close and correct a labour
    episode.

## 6. Delivery and newborn capture

Use MINSANTE maternity and newborn-care standards as the local
foundation, supplemented by WHO guidance.

### 6.1 Proposed delivery record fields

  -----------------------------------------------------------------------
  Data group                          Suggested fields
  ----------------------------------- -----------------------------------
  Delivery episode                    Pregnancy ID, labour episode ID,
                                      admission date/time, delivery
                                      date/time

  Delivery method                     Vaginal, assisted vaginal or
                                      caesarean, with approved detail

  Birth outcome                       Live birth, stillbirth or other
                                      clinically approved outcome

  Maternal outcome                    Complications, interventions,
                                      estimated blood loss if recorded,
                                      condition after delivery

  Newborn identity                    Newborn ID, sex, birth order,
                                      singleton or multiple birth

  Newborn assessment                  Birth weight, Apgar at 1 and 5
                                      minutes, immediate condition and
                                      resuscitation information where
                                      applicable

  Placenta and third stage            Placental delivery, completeness
                                      and approved third-stage management
                                      details

  Staff                               Attending clinician, midwife/nurse
                                      and other responsible personnel

  Postpartum follow-up                Maternal and newborn observations,
                                      complications, referrals and
                                      follow-up plan
  -----------------------------------------------------------------------

For multiple births, each newborn must have a separate newborn record
linked to the same delivery episode. Do not store multiple newborns in
one set of fields.

The facility must approve the exact definitions, required fields, units
and timing of newborn and maternal observations.

## 7. Numeric ranges and validation safeguards

Do not hardcode clinical ranges based on assumptions or generic internet
values. ClinicCare should use a versioned clinical configuration table.

### 7.1 Recommended configuration properties

  -----------------------------------------------------------------------
  Property                            Description
  ----------------------------------- -----------------------------------
  Clinical field                      The measurement or observation
                                      being configured

  Unit                                Approved unit of measurement

  Permitted input range               Clinically approved technical input
                                      limits

  Normal/reference range              Approved reference interpretation,
                                      where applicable

  Warning threshold                   Approved threshold requiring
                                      attention

  Critical threshold                  Approved threshold requiring urgent
                                      escalation

  Applicable context                  ANC, labour or postpartum

  Gestational context                 Gestational-age context, where
                                      applicable

  Source                              MINSANTE, WHO or approved facility
                                      protocol

  Standard version                    Document title, version and
                                      effective date

  Approval                            Approver, role and approval date
  -----------------------------------------------------------------------

### 7.2 Separate three kinds of validation

ClinicCare must distinguish:

1.  **Input validation:** Is the entered value technically plausible and
    correctly formatted?
2.  **Clinical warning:** Does the value require attention under the
    approved clinical protocol?
3.  **Critical alert:** Does the value require urgent escalation under
    the approved protocol?

A value outside a reference range should not automatically be rejected.
An unusual measurement may be real and clinically important. Preserve
the original entry, show the appropriate warning and invoke the approved
response workflow.

### 7.3 Clinical configuration governance

Every configured threshold must have:

-   A named clinical source and version.
-   A facility-approved interpretation.
-   An effective date.
-   An authorized approver.
-   A change history.
-   Regression tests for affected validation and alert behavior.

A standards update must not silently reinterpret historical records.
Historical records should retain the standard version that applied when
they were recorded.

## 8. Decisions requiring clinical approval

  -----------------------------------------------------------------------------
  Decision ID       Decision          Proposed direction  Required approval
  ----------------- ----------------- ------------------- ---------------------
  OD-MAT-ANC-01     ANC schedule      MINSANTE-aligned,   Clinical Lead
                                      WHO eight-contact   
                                      reference model     

  OD-MAT-ANC-02     ANC field         MINSANTE baseline   Obstetric/Maternity
                    dictionary        plus WHO additions  Lead
                                      where approved      

  OD-MAT-ANC-03     ANC measurement   Versioned           Clinical Lead
                    ranges            facility-approved   
                                      clinical reference  
                                      table               

  OD-MAT-LAB-01     Partograph versus Evaluate WHO LCG    Clinical Lead
                    Labour Care Guide adoption; confirm   
                                      compatibility with  
                                      applicable national 
                                      guidance            

  OD-MAT-LAB-02     Labour            Follow the selected Maternity Lead
                    observation       chart's official    
                    intervals         instructions        

  OD-MAT-LAB-03     Labour alert      Use only the        Clinical Lead
                    thresholds        selected chart's    
                                      approved thresholds 

  OD-MAT-DEL-01     Delivery outcome  MINSANTE-aligned    Maternity Lead
                    definitions       definitions         

  OD-MAT-DEL-02     Newborn           MINSANTE + WHO      Neonatal/Paediatric
                    assessment fields newborn-care        Lead
                                      guidance            

  OD-MAT-DEL-03     Multiple births   Separate newborn    Product Owner +
                                      records per         Clinical Lead
                                      delivery            
  -----------------------------------------------------------------------------

## 9. Implementation recommendation

Use **MINSANTE as the local authority, WHO as the clinical reference,
and a signed Santé Plus clinical protocol as the software configuration
authority**.

The most urgent decision is whether the facility will use the
traditional MINSANTE partograph or adopt the WHO Labour Care Guide. This
choice affects:

-   The data model.
-   The labour monitoring interface.
-   Observation intervals.
-   Clinical alert thresholds.
-   Printed chart rendering.
-   Historical record interpretation.
-   Clinical testing and staff training.

Do not finalize partograph or delivery validation logic until the
selected chart and the associated clinical protocol are approved.

## 10. References for clinical review

The following sources should be obtained and reviewed in their current
applicable editions before final approval:

1.  **MINSANTE Cameroon** --- *Normes et Standards en Santé de la
    Reproduction et Planification Familiale au Cameroun* (March 2018).
2.  **WHO** --- *WHO recommendations on antenatal care for a positive
    pregnancy experience* (2016), including the eight-contact model and
    subsequent applicable updates.
3.  **WHO** --- *WHO Labour Care Guide: User's Manual* and associated
    implementation resources.
4.  **MINSANTE Cameroon** --- applicable national maternity,
    intrapartum, delivery, newborn and postpartum care protocols.
5.  **WHO** --- applicable recommendations for intrapartum care,
    maternal and newborn care, and clinical classifications.

**Approval note:** The clinical leadership should verify the current
national documents and any later MINSANTE circulars or facility
directives before signing off the field dictionary, numeric ranges or
labour chart.

------------------------------------------------------------------------

**Document status:** Proposed clinical standards baseline --- not yet
approved for production configuration.
