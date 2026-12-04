import React from 'react';
import { useNexora } from '../state/NexoraContext';
import {
  ActivityPage,
  BackupPage,
  CachePage,
  ChannelsPage,
  CustomizePage,
  NxDuplicatePage,
  NxTransferPage,
  NxUploadPage,
  StoragePage,
  TrashPage,
} from './SubPagesA';
import {
  AccountPage,
  BackendConfigPage,
  DebugPage,
  DetailPage,
  GooglePage,
  LinkBridgePage,
  LoginPage,
  MultiCloudPage,
  PersonalizationPage,
  TgConfigPage,
} from './SubPagesB';

export const SubPageHost: React.FC = () => {
  const { subPage } = useNexora();
  if (!subPage) return null;

  switch (subPage) {
    case 'upload':
      return <NxUploadPage />;
    case 'transfer':
      return <NxTransferPage />;
    case 'duplicates':
      return <NxDuplicatePage />;
    case 'trash':
      return <TrashPage />;
    case 'activity':
      return <ActivityPage />;
    case 'storage':
      return <StoragePage />;
    case 'channels':
      return <ChannelsPage />;
    case 'backup':
      return <BackupPage />;
    case 'customize':
      return <CustomizePage />;
    case 'cache':
      return <CachePage />;
    case 'login':
      return <LoginPage />;
    case 'tgconfig':
      return <TgConfigPage />;
    case 'google':
      return <GooglePage />;
    case 'multicloud':
      return <MultiCloudPage />;
    case 'link':
      return <LinkBridgePage />;
    case 'config':
      return <BackendConfigPage />;
    case 'account':
      return <AccountPage />;
    case 'personalization':
      return <PersonalizationPage />;
    case 'debug':
      return <DebugPage />;
    case 'detail':
      return <DetailPage />;
    default:
      return null;
  }
};
