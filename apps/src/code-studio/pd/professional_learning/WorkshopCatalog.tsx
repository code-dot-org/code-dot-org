import {Typography} from '@mui/material';
import React, {useCallback, useEffect, useRef, useState} from 'react';

import {queryParams, updateQueryParam} from '@cdo/apps/code-studio/utils';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {ZIP_REGEX} from '@cdo/apps/signUpFlow/signUpFlowConstants';

import {SessionInfo} from '../workshops/types';

import RegionalWorkshopCatalogCard from './RegionalWorkshopCatalogCard';
import WorkshopCatalogHeader from './WorkshopCatalogHeader';

import style from './workshopCatalog.module.scss';

const NO_ZIP_TEXT = 'Enter a zip code first';
const LOAD_FAILURE_TEXT = 'Unable to load workshops. Please try again.';

// Pd::Workshop#summarize_for_regional_workshop_page, plus national.
export interface CatalogWorkshop {
  id: number;
  course: string;
  subject: string | null;
  name: string | null;
  capacity: number;
  num_enrollments: number;
  grade_levels: string[] | null;
  sessions: SessionInfo[] | null;
  format: string;
  location_name: string | null;
  fee: string | null;
  has_prereq: boolean;
  national: boolean;
}

export interface WorkshopCatalogDataResponse {
  regional_partner: {name: string | null; additional_info: string | null};
  workshops: CatalogWorkshop[];
}

interface WorkshopCatalogProps {
  zipFromSchoolInfo?: string;
}

// The workshop catalog page behind the unified-workshop-catalog experiment:
// one list of national and regional workshops from workshop_catalog_data
export default function WorkshopCatalog({
  zipFromSchoolInfo,
}: WorkshopCatalogProps) {
  const [zipCode, setZipCode] = useState('');
  const [zipErrorMessage, setZipErrorMessage] = useState<string | undefined>(
    undefined
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [regionalPartnerText, setRegionalPartnerText] = useState(NO_ZIP_TEXT);
  const [regionalPartnerName, setRegionalPartnerName] = useState('');
  const [regionalPartnerInfo, setRegionalPartnerInfo] = useState('');
  const [workshops, setWorkshops] = useState<CatalogWorkshop[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const isSubmittingRef = useRef(false);

  const loadWorkshops = useCallback(
    async (zip: string | null, analyticsEvent: string) => {
      if (isSubmittingRef.current) {
        return;
      }
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        const url = zip
          ? `/professional-learning/workshop_catalog_data?zip=${zip}`
          : '/professional-learning/workshop_catalog_data';
        const response = await fetch(url, {
          headers: {Accept: 'application/json'},
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const {
          regional_partner: partner,
          workshops: newWorkshops,
        }: WorkshopCatalogDataResponse = await response.json();

        setLoadFailed(false);
        setWorkshops(newWorkshops);
        setRegionalPartnerName(partner.name || '');
        setRegionalPartnerInfo(partner.additional_info || '');
        if (partner.name) {
          setRegionalPartnerText(partner.name);
        } else {
          setRegionalPartnerText(
            zip ? 'No regional partner found' : NO_ZIP_TEXT
          );
        }

        const numNational = newWorkshops.filter(ws => ws.national).length;
        analyticsReporter.sendEvent(analyticsEvent, {
          'zip code': zip || null,
          'regional partner': partner.name || null,
          'number of regional workshops': newWorkshops.length - numNational,
          'number of national workshops': numNational,
        });
      } catch (error) {
        console.error('Error fetching workshop catalog data:', error);
        setLoadFailed(true);
        setWorkshops([]);
        setRegionalPartnerText(LOAD_FAILURE_TEXT);
        setRegionalPartnerName('');
        setRegionalPartnerInfo('');
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    []
  );

  useEffect(() => {
    const zipParam = queryParams('zip');
    const prepopulatedZip =
      (typeof zipParam === 'string' && zipParam) || zipFromSchoolInfo;
    if (prepopulatedZip && ZIP_REGEX.test(prepopulatedZip)) {
      setZipCode(prepopulatedZip);
      loadWorkshops(prepopulatedZip, EVENTS.REGIONAL_WS_CATALOG_PAGE_VISITED);
    } else {
      loadWorkshops(null, EVENTS.REGIONAL_WS_CATALOG_PAGE_VISITED);
    }
  }, [zipFromSchoolInfo, loadWorkshops]);

  const handleSubmitZip = () => {
    if (!ZIP_REGEX.test(zipCode)) {
      setZipErrorMessage('Invalid ZIP code');
      return;
    }
    setZipErrorMessage(undefined);
    updateQueryParam('zip', zipCode, true);
    loadWorkshops(zipCode, EVENTS.REGIONAL_WS_CATALOG_ZIP_ENTERED);
  };

  const renderWorkshops = () => {
    if (workshops === null) {
      return null;
    }
    if (loadFailed) {
      return <Typography variant="body2">{LOAD_FAILURE_TEXT}</Typography>;
    }
    if (workshops.length === 0) {
      // TODO TEACHING-511: replace with the designed empty state.
      return (
        <Typography variant="body2">
          No upcoming workshops. Check back another time.
        </Typography>
      );
    }
    return (
      <div className={style.workshopGrid}>
        {workshops.map(ws => (
          // TODO: Replace with condensed workshop card component
          <RegionalWorkshopCatalogCard
            key={ws.id}
            id={ws.id}
            course={ws.course}
            subject={ws.subject}
            name={ws.name}
            capacity={ws.capacity}
            numEnrollments={ws.num_enrollments}
            supportedGradeLevels={ws.grade_levels}
            sessions={ws.sessions || []}
            format={ws.format}
            locationName={ws.location_name}
            fee={ws.fee || ''}
            hasPrereq={ws.has_prereq}
          />
        ))}
      </div>
    );
  };

  return (
    <div className={style.workshopCatalog}>
      <WorkshopCatalogHeader
        zipCode={zipCode}
        zipErrorMessage={zipErrorMessage}
        onZipCodeChange={setZipCode}
        onSubmitZip={handleSubmitZip}
        isSubmitting={isSubmitting}
        regionalPartnerText={regionalPartnerText}
        regionalPartnerName={regionalPartnerName}
        regionalPartnerInfo={regionalPartnerInfo}
      />
      <section className={style.workshops}>{renderWorkshops()}</section>
    </div>
  );
}
