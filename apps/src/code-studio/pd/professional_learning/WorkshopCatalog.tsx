import {Typography} from '@mui/material';
import React, {useCallback, useEffect, useRef, useState} from 'react';

import {queryParams, updateQueryParam} from '@cdo/apps/code-studio/utils';
import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {ZIP_REGEX} from '@cdo/apps/signUpFlow/signUpFlowConstants';
import HttpClient from '@cdo/apps/util/HttpClient';

import WorkshopCatalogCard from './WorkshopCatalogCard';
import WorkshopCatalogEmptyState from './WorkshopCatalogEmptyState';
import WorkshopCatalogHeader from './WorkshopCatalogHeader';
import {
  CatalogWorkshop,
  WorkshopCatalogDataResponse,
} from './workshopCatalogTypes';

import style from './workshopCatalog.module.scss';

const NO_ZIP_TEXT = 'Enter a zip code first';
const LOAD_FAILURE_TEXT = 'Unable to load workshops. Please try again.';

interface WorkshopCatalogProps {
  zipFromSchoolInfo?: string;
}

// One list of national and regional workshops from workshop_catalog_data.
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
  // The ZIP the shown workshops were loaded for; the field may differ.
  const [workshopsZip, setWorkshopsZip] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Only the most recent request may update the page.
  const latestRequestIdRef = useRef(0);

  const loadWorkshops = useCallback(
    async (zip: string | null, analyticsEvent: string) => {
      const requestId = ++latestRequestIdRef.current;
      const isStale = () => requestId !== latestRequestIdRef.current;
      setIsSubmitting(true);
      try {
        const url = zip
          ? `/professional-learning/workshop_catalog_data?zip=${zip}`
          : '/professional-learning/workshop_catalog_data';
        const {
          value: {regional_partner: partner, workshops: newWorkshops},
        } = await HttpClient.fetchJson<WorkshopCatalogDataResponse>(url, {
          headers: {Accept: 'application/json'},
        });
        if (isStale()) {
          return;
        }

        setLoadFailed(false);
        setWorkshops(newWorkshops);
        setWorkshopsZip(zip);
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
        if (isStale()) {
          return;
        }
        console.error('Error fetching workshop catalog data:', error);
        setLoadFailed(true);
        setWorkshops([]);
        setWorkshopsZip(null);
        setRegionalPartnerText(LOAD_FAILURE_TEXT);
        setRegionalPartnerName('');
        setRegionalPartnerInfo('');
      } finally {
        if (!isStale()) {
          setIsSubmitting(false);
        }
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
    if (loadFailed) {
      return (
        <Typography variant="body2" role="alert">
          {LOAD_FAILURE_TEXT}
        </Typography>
      );
    }
    // Render nothing until the first response; the Submit button shows it is loading.
    if (workshops === null) {
      return null;
    }
    if (workshops.length === 0) {
      return <WorkshopCatalogEmptyState zipSearched={!!workshopsZip} />;
    }
    return (
      <div className={style.workshopGrid}>
        {workshops.map(ws => (
          <WorkshopCatalogCard key={ws.id} workshop={ws} />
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
        regionalPartnerZip={workshopsZip}
      />
      <section className={style.workshops} aria-busy={isSubmitting}>
        {renderWorkshops()}
      </section>
    </div>
  );
}
