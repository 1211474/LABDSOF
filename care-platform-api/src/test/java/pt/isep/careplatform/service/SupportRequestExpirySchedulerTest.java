package pt.isep.careplatform.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class SupportRequestExpirySchedulerTest {

    @Mock
    private SupportRequestExpiryService expiryService;

    @Test
    void pollDelegatesToTheExpiryService() {
        new SupportRequestExpiryScheduler(expiryService).poll();

        verify(expiryService).expireDueRequests();
    }
}
