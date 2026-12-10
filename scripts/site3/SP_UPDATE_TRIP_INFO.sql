CREATE OR REPLACE PROCEDURE SP_UPDATE_TRIP_INFO (
    p_trip_id IN NUMBER, p_new_duration IN NUMBER, p_new_sub_type IN VARCHAR2
) AS
BEGIN
    SAVEPOINT site3_update_trip;
    UPDATE TRIP_3A SET duration = p_new_duration,
        end_date = start_date + NUMTODSINTERVAL(p_new_duration, 'SECOND')
    WHERE trip_id = p_trip_id;
    IF SQL%ROWCOUNT = 0 THEN
        RAISE_APPLICATION_ERROR(-20002, 'Khong tim thay chuyen di tai Site 3.');
    END IF;
    UPDATE TRIP_3B SET subscription_type = p_new_sub_type WHERE trip_id = p_trip_id;
    IF SQL%ROWCOUNT = 0 THEN
        RAISE_APPLICATION_ERROR(-20005, 'Chuyen di thieu manh TRIP_3B.');
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK TO site3_update_trip;
        RAISE;
END;
/
SHOW ERRORS PROCEDURE SP_UPDATE_TRIP_INFO
