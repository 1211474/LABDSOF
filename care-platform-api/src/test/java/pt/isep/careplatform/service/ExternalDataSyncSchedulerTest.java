package pt.isep.careplatform.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class ExternalDataSyncSchedulerTest {

    @Mock
    private ExternalServiceSyncService syncService;

    @Test
    void pollDelegatesToTheSyncService() {
        new ExternalDataSyncScheduler(syncService).poll();

        verify(syncService).syncDue();
    }
}
